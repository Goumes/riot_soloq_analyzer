import os
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch
from zipfile import ZipFile

from dotenv import dotenv_values

from coach_bridge.desktop import check_import, import_legacy, prepare, set_riot_key


class InstalledApplicationTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix="SoloQ installation ")
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.source = self.root / "old application"
        self.data = self.root / "user data"
        self.database = "web/.wrangler/state/v3/d1/miniflare-D1DatabaseObject/player.sqlite"
        database = self.source / self.database
        database.parent.mkdir(parents=True)
        with closing(sqlite3.connect(database)) as db:
            db.executescript("""
                CREATE TABLE profiles(id TEXT, puuid TEXT);
                INSERT INTO profiles VALUES ('main','synthetic-main'), ('mid','synthetic-mid');
                CREATE TABLE matches(id TEXT, profile_id TEXT);
                INSERT INTO matches VALUES ('one','main'), ('two','mid');
                CREATE TABLE app_meta(profile_id TEXT, key TEXT, value TEXT);
                INSERT INTO app_meta VALUES ('mid','workspace:coach.chatDraft','"Saved draft"');
            """)
        self.key = "RGAPI-" + "synthetic-private-setting-for-tests"
        (self.source / "web/.dev.vars").write_text("RIOT_API_KEY=" + self.key)
        objects = self.source / "web/.wrangler/state/v3/r2/blobs"
        objects.mkdir(parents=True)
        (objects / "object.bin").write_bytes(b"saved detailed match")

    def test_migration_preserves_both_accounts_objects_drafts_and_private_configuration(self):
        import_legacy(self.source, self.data)
        with closing(sqlite3.connect(self.data / self.database)) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM profiles").fetchone()[0], 2)
            self.assertEqual(db.execute("SELECT count(*) FROM matches").fetchone()[0], 2)
            self.assertEqual(
                db.execute("SELECT value FROM app_meta").fetchone()[0], '"Saved draft"'
            )
        self.assertEqual(dotenv_values(self.data / "web/.dev.vars")["RIOT_API_KEY"], self.key)
        self.assertEqual(
            (self.data / "web/.wrangler/state/v3/r2/blobs/object.bin").read_bytes(),
            b"saved detailed match",
        )
        self.assertTrue((self.source / self.database).exists())

    def test_updates_preserve_data_and_credentials_and_backup_each_new_version_once(self):
        import_legacy(self.source, self.data)
        prepare(self.data, "1.1.0", 5100, 8700)
        original = dotenv_values(self.data / "web/.dev.vars")
        prepare(self.data, "1.1.0", 5101, 8701)
        self.assertEqual(len(list((self.data / "backups").iterdir())), 1)
        prepare(self.data, "1.2.0", 5102, 8702)
        settings = dotenv_values(self.data / "web/.dev.vars")
        self.assertEqual(settings["RIOT_API_KEY"], original["RIOT_API_KEY"])
        self.assertEqual(settings["SOLOQ_COACH_BRIDGE_TOKEN"], original["SOLOQ_COACH_BRIDGE_TOKEN"])
        backups = list((self.data / "backups").iterdir())
        self.assertEqual(len(backups), 2)
        for backup in backups:
            with closing(sqlite3.connect(backup / self.database)) as db:
                self.assertEqual(db.execute("PRAGMA integrity_check").fetchone()[0], "ok")
                self.assertEqual(db.execute("SELECT count(*) FROM matches").fetchone()[0], 2)

    def test_import_refuses_to_overwrite_existing_accounts(self):
        import_legacy(self.source, self.data)
        with self.assertRaisesRegex(ValueError, "ya contiene"):
            import_legacy(self.source, self.data)
        with closing(sqlite3.connect(self.data / self.database)) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM matches").fetchone()[0], 2)

    def test_key_changes_preserve_other_settings_and_reject_newlines(self):
        prepare(self.data, "1.1.0", 5100, 8700)
        previous = dotenv_values(self.data / "web/.dev.vars")
        set_riot_key(self.data, self.key)
        settings = dotenv_values(self.data / "web/.dev.vars")
        self.assertEqual(settings["RIOT_API_KEY"], self.key)
        self.assertTrue(all(settings[key] == value for key, value in previous.items()))
        with self.assertRaises(ValueError):
            set_riot_key(self.data, self.key + "\nOTHER=value")
        self.assertEqual(dotenv_values(self.data / "web/.dev.vars")["RIOT_API_KEY"], self.key)

    def test_invalid_import_configuration_fails_before_any_player_data_changes(self):
        (self.source / "web/.dev.vars").write_text("RIOT_API_KEY=invalid")
        with self.assertRaises(ValueError):
            import_legacy(self.source, self.data)
        self.assertFalse((self.data / self.database).exists())

    def test_sqlite_snapshot_includes_committed_wal_data(self):
        with closing(sqlite3.connect(self.source / self.database)) as connection:
            connection.execute("PRAGMA journal_mode=WAL")
            connection.execute("INSERT INTO matches VALUES ('three','mid')")
            connection.commit()
            import_legacy(self.source, self.data)
            with closing(sqlite3.connect(self.data / self.database)) as copied:
                self.assertEqual(copied.execute("SELECT count(*) FROM matches").fetchone()[0], 3)
        self.assertFalse(any(self.data.rglob("*-wal")))

    def test_missing_or_nested_installation_is_rejected(self):
        for source in (self.root / "missing", self.data, self.source):
            target = self.source / "nested" if source == self.source else self.data
            with self.subTest(source=source), self.assertRaises(ValueError):
                import_legacy(source, target)

    def test_web_and_enclosing_extraction_folders_are_accepted(self):
        for selected in (self.source / "web", self.root):
            with self.subTest(selected=selected):
                self.assertEqual(check_import(selected, self.data), {"accounts": 2, "matches": 2})
        import_legacy(self.source / "web", self.data)
        self.assertEqual(
            check_import(self.source, self.root / "another"),
            {
                "accounts": 2,
                "matches": 2,
            },
        )

    def test_zip_import_uses_private_data_and_ignores_code_and_authentication(self):
        archive = self.root / "private backup.zip"
        with ZipFile(archive, "w") as output:
            for path in self.source.rglob("*"):
                if path.is_file():
                    output.write(path, "SoloQ Lab/" + path.relative_to(self.source).as_posix())
            output.writestr("SoloQ Lab/.codex/auth.json", '{"secret":"do-not-import"}')
            output.writestr("SoloQ Lab/scripts/unused.py", "obsolete code")
        summary = import_legacy(archive, self.data)
        self.assertEqual(summary, {"accounts": 2, "matches": 2})
        self.assertEqual(dotenv_values(self.data / "web/.dev.vars")["RIOT_API_KEY"], self.key)
        self.assertFalse((self.data / ".codex").exists())
        self.assertFalse((self.data / "scripts").exists())
        self.assertEqual(
            (self.data / "web/.wrangler/state/v3/r2/blobs/object.bin").read_bytes(),
            b"saved detailed match",
        )

    def test_source_code_without_data_explains_why_github_is_not_a_backup(self):
        source = self.root / "checkout"
        (source / "web").mkdir(parents=True)
        with self.assertRaisesRegex(ValueError, "GitHub no incluye"):
            check_import(source, self.data)
        (source / "web/.wrangler/state").mkdir(parents=True)
        with self.assertRaisesRegex(ValueError, "GitHub no incluye"):
            check_import(source, self.data)
        self.assertFalse(self.data.exists())

    def test_multiple_extracted_installations_require_an_explicit_choice(self):
        another = self.root / "another/web/.wrangler/state"
        another.mkdir(parents=True)
        with self.assertRaisesRegex(ValueError, "varias instalaciones"):
            check_import(self.root, self.data)

    def test_corrupt_sqlite_fails_before_target_changes(self):
        (self.source / self.database).write_bytes(b"not a sqlite database")
        with self.assertRaises(sqlite3.DatabaseError):
            import_legacy(self.source, self.data)
        self.assertFalse(self.data.exists())

    def test_unsafe_or_invalid_zip_is_rejected_without_creating_target_data(self):
        archive = self.root / "unsafe.zip"
        for filename in ("../escaped.txt", "C:/outside.txt", "..\\outside.txt"):
            with self.subTest(filename=filename):
                with ZipFile(archive, "w") as output:
                    output.writestr(filename, "not allowed")
                with self.assertRaisesRegex(ValueError, "rutas no válidas"):
                    import_legacy(archive, self.data)
        archive.write_bytes(b"truncated zip")
        with self.assertRaisesRegex(ValueError, "ZIP válida"):
            import_legacy(archive, self.data)
        self.assertFalse(self.data.exists())

    def test_failed_commit_restores_original_configuration_and_database(self):
        prepare(self.data, "1.1.0", 5100, 8700)
        # Windows temp roots can use their 8.3 alias; the importer resolves it.
        config = (self.data / "web/.dev.vars").resolve()
        previous = config.read_bytes()
        target = self.data / self.database
        target.parent.mkdir(parents=True)
        with closing(sqlite3.connect(target)) as db:
            db.executescript("CREATE TABLE profiles(id TEXT, puuid TEXT);")
        replace = os.replace

        def fail_configuration_once(source, destination):
            if Path(destination) == config:
                raise OSError("synthetic disk failure")
            return replace(source, destination)

        with patch("coach_bridge.desktop.os.replace", side_effect=fail_configuration_once):
            with self.assertRaisesRegex(OSError, "synthetic disk failure"):
                import_legacy(self.source, self.data)
        self.assertEqual(config.read_bytes(), previous)
        with closing(sqlite3.connect(target)) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM profiles").fetchone()[0], 0)
        backups = list((self.data / "backups").glob("before-import-*"))
        self.assertEqual(len(backups), 1)
        self.assertEqual((backups[0] / "web/.dev.vars").read_bytes(), previous)

    def test_preferences_and_empty_drafts_do_not_block_import_and_are_backed_up(self):
        target = self.data / self.database
        target.parent.mkdir(parents=True)
        with closing(sqlite3.connect(target)) as db:
            db.executescript("""
                CREATE TABLE app_meta(key TEXT, value TEXT);
                INSERT INTO app_meta VALUES ('workspace:coach.mode','"chat"');
                INSERT INTO app_meta VALUES ('workspace:coach.chatDraft','""');
                INSERT INTO app_meta VALUES ('workspace:forms.drafts','{}');
            """)
        import_legacy(self.source, self.data)
        backup = next((self.data / "backups").glob("before-import-*"))
        with closing(sqlite3.connect(backup / self.database)) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM app_meta").fetchone()[0], 3)

    def test_real_unsent_text_is_not_silently_replaced(self):
        target = self.data / self.database
        target.parent.mkdir(parents=True)
        with closing(sqlite3.connect(target)) as db:
            db.executescript("""
                CREATE TABLE app_meta(key TEXT, value TEXT);
                INSERT INTO app_meta VALUES ('workspace:coach.chatDraft','"My unsent question"');
            """)
        with self.assertRaisesRegex(ValueError, "borradores de texto"):
            import_legacy(self.source, self.data)
        with closing(sqlite3.connect(target)) as db:
            self.assertEqual(
                db.execute("SELECT value FROM app_meta").fetchone()[0], '"My unsent question"'
            )
