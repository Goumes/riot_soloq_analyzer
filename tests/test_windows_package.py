import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from zipfile import ZipFile

from scripts.package_windows import create_archive


class WindowsPackageTests(unittest.TestCase):
    def test_private_handoff_preserves_sqlite_data_and_excludes_installed_runtimes(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "web/.wrangler/state/v3/d1").mkdir(parents=True)
            (root / "web/.dev.vars").write_text('RIOT_API_KEY="synthetic-private-setting"')
            (root / "README.md").write_text("Application source")
            (root / "node_modules").mkdir()
            (root / "node_modules/ignored.js").write_text("must stay out")
            (root / ".coach_runtime/logs").mkdir(parents=True)
            (root / ".coach_runtime/state").mkdir()
            (root / ".coach_runtime/logs/logs_2.sqlite").write_text("host log")
            (root / ".coach_runtime/state/state_5.sqlite").write_text("host state")
            journal = root / ".coach_runtime/runs.sqlite3"
            with closing(sqlite3.connect(journal)) as db:
                db.executescript("CREATE TABLE runs(id TEXT); INSERT INTO runs VALUES ('saved');")
            database = root / "web/.wrangler/state/v3/d1/test.sqlite"
            with closing(sqlite3.connect(database)) as db:
                db.executescript(
                    "CREATE TABLE saved(value TEXT); INSERT INTO saved VALUES ('retained');"
                )
            path = create_archive(root, ["README.md"], root / "backups/windows/app.zip")
            with ZipFile(path) as archive:
                names = set(archive.namelist())
                self.assertIn("SoloQ Lab/web/.dev.vars", names)
                self.assertIn("SoloQ Lab/.coach_runtime/runs.sqlite3", names)
                self.assertFalse(any(".coach_runtime/logs/" in name for name in names))
                self.assertFalse(any(".coach_runtime/state/" in name for name in names))
                self.assertFalse(any("node_modules" in name or ".git/" in name for name in names))
                data = archive.read("SoloQ Lab/web/.wrangler/state/v3/d1/test.sqlite")
                restored = root / "restored.sqlite"
                restored.write_bytes(data)
                with closing(sqlite3.connect(restored)) as db:
                    self.assertEqual(
                        db.execute("SELECT value FROM saved").fetchone()[0], "retained"
                    )

    def test_private_directories_and_traversal_cannot_be_added_as_source(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "web").mkdir()
            (root / "web/.dev.vars").write_text("private")
            for name in ("../outside", ".codex/auth.json", "node_modules/hidden.js"):
                with self.subTest(name=name), self.assertRaises(ValueError):
                    create_archive(root, [name], root / "backups/app.zip")
