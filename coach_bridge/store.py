"""Bounded local recovery journal; stores results, never bearer tokens or prompts."""

from __future__ import annotations

import json
import sqlite3
import time
from contextlib import closing, contextmanager
from pathlib import Path


class RunStore:
    def __init__(self, path: Path):
        self.path = path
        path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        with self._connect() as db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS runs "
                "(id TEXT PRIMARY KEY, updated REAL NOT NULL, payload TEXT NOT NULL)"
            )
            # A restart cannot resume a model turn. Preserve its interruption without retrying.
            for run_id, raw in db.execute("SELECT id,payload FROM runs"):
                data = json.loads(raw)
                if data.get("status") == "running":
                    data.update(
                        status="interrupted", error="El puente se reinició durante la respuesta"
                    )
                    db.execute("UPDATE runs SET payload=? WHERE id=?", (json.dumps(data), run_id))
        path.chmod(0o600)

    @contextmanager
    def _connect(self):
        with closing(sqlite3.connect(self.path, timeout=10)) as db, db:
            yield db

    def get(self, run_id: str) -> dict | None:
        with self._connect() as db:
            row = db.execute(
                "SELECT payload FROM runs WHERE id=? AND updated>?",
                (run_id, time.time() - 7 * 86400),
            ).fetchone()
        return json.loads(row[0]) if row else None

    def save(self, run_id: str, data: dict) -> None:
        with self._connect() as db:
            db.execute(
                "INSERT INTO runs VALUES(?,?,?) ON CONFLICT(id) "
                "DO UPDATE SET updated=excluded.updated,payload=excluded.payload",
                (run_id, time.time(), json.dumps(data, ensure_ascii=False)),
            )
            db.execute("DELETE FROM runs WHERE updated<?", (time.time() - 7 * 86400,))
            db.execute(
                "DELETE FROM runs WHERE id NOT IN "
                "(SELECT id FROM runs ORDER BY updated DESC LIMIT 100)"
            )
