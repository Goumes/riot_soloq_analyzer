import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

from dotenv import dotenv_values

from coach_bridge.desktop import import_legacy, prepare, set_riot_key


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
