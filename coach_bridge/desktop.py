"""Private configuration, backups and migration for the installed desktop app."""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import socket
import sqlite3
import sys
import tempfile
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import dotenv_values

from scripts.configure_coach import configure, local_url


def snapshot(source: Path, destination: Path) -> None:
    """Copy stopped application state, including committed SQLite WAL contents."""
    if source.is_symlink():
        raise ValueError("La instalación contiene enlaces; selecciona la carpeta original.")
    if source.is_dir():
        destination.mkdir(parents=True, exist_ok=True, mode=0o700)
        for child in source.iterdir():
            if child.name.endswith(("-wal", "-shm", ".tmp")):
                continue
            snapshot(child, destination / child.name)
    elif source.is_file():
        destination.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        if source.suffix in {".sqlite", ".sqlite3", ".db"}:
            with closing(sqlite3.connect(source.as_uri() + "?mode=ro", uri=True)) as original:
                with closing(sqlite3.connect(destination)) as copied:
                    original.backup(copied)
                    if copied.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                        raise ValueError("No se ha podido verificar la base de datos.")
        else:
            shutil.copyfile(source, destination)
        destination.chmod(0o600)


def config_path(data: Path) -> Path:
    return data / "web/.dev.vars"


def prepare(data: Path, version: str, app_port: int, bridge_port: int) -> None:
    data.mkdir(parents=True, exist_ok=True, mode=0o700)
    marker = data / ".runtime/backup-version.json"
    previous = json.loads(marker.read_text()) if marker.exists() else None
    state = data / "web/.wrangler/state"
    if previous != version and state.exists():
        backups = data / "backups"
        backups.mkdir(exist_ok=True, mode=0o700)
        directory = Path(
            tempfile.mkdtemp(
                prefix=datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ-") + version + "-",
                dir=backups,
            )
        )
        for name in ("web/.wrangler/state", "web/.dev.vars", ".coach_runtime/runs.sqlite3"):
            snapshot(data / name, directory / name)
    configure(
        config_path(data),
        f"http://127.0.0.1:{app_port}",
        f"http://127.0.0.1:{bridge_port}",
    )
    marker.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    marker.write_text(json.dumps(version), encoding="utf-8")


def set_riot_key(data: Path, value: object) -> None:
    if not isinstance(value, str) or not re.fullmatch(r"RGAPI-[A-Za-z0-9-]{20,120}", value):
        raise ValueError("Introduce una Personal API Key de Riot válida.")
    path = config_path(data)
    old = path.read_text(encoding="utf-8")
    line = "RIOT_API_KEY=" + json.dumps(value)
    pattern = re.compile(r"^(?:export\s+)?RIOT_API_KEY\s*=.*$", re.MULTILINE)
    updated = (
        pattern.sub(lambda _: line, old)
        if pattern.search(old)
        else old.rstrip() + "\n" + line + "\n"
    )
    handle, temporary = tempfile.mkstemp(prefix=".dev.vars.", dir=path.parent)
    try:
        with os.fdopen(handle, "w", encoding="utf-8") as output:
            output.write(updated)
            output.flush()
            os.fsync(output.fileno())
        os.replace(temporary, path)
        path.chmod(0o600)
    finally:
        Path(temporary).unlink(missing_ok=True)


def assert_empty(data: Path) -> None:
    for path in (data / "web/.wrangler/state/v3/d1").rglob("*.sqlite"):
        if path.name == "metadata.sqlite":
            continue
        with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as db:
            tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master")}
            for table in ("matches", "chat_threads", "annotations", "coach_sessions"):
                if table in tables and db.execute(f'SELECT count(*) FROM "{table}"').fetchone()[0]:
                    raise ValueError(
                        "La aplicación ya contiene datos. Usa sus opciones de importación JSON."
                    )
            if (
                "profiles" in tables
                and db.execute("SELECT count(*) FROM profiles WHERE puuid IS NOT NULL").fetchone()[
                    0
                ]
            ):
                raise ValueError("La aplicación ya contiene cuentas; no se sobrescribirán.")
            if (
                "app_meta" in tables
                and db.execute(
                    "SELECT count(*) FROM app_meta WHERE key LIKE 'workspace:%'"
                ).fetchone()[0]
            ):
                raise ValueError("La aplicación contiene borradores; expórtalos antes de importar.")


def import_legacy(source: Path, data: Path) -> None:
    source = source.resolve()
    data = data.resolve()
    state = source / "web/.wrangler/state"
    if source == data or source in data.parents or data in source.parents or not state.is_dir():
        raise ValueError("Selecciona la carpeta anterior de SoloQ Lab que contiene web.")
    assert_empty(data)
    settings = dotenv_values(config_path(source), interpolate=False)
    if settings.get("RIOT_API_KEY") and not re.fullmatch(
        r"RGAPI-[A-Za-z0-9-]{20,120}", settings["RIOT_API_KEY"]
    ):
        raise ValueError("La instalación anterior no contiene una clave de Riot válida.")
    if settings.get("SOLOQ_COACH_APP_URL"):
        url = urlsplit(local_url(settings["SOLOQ_COACH_APP_URL"]))
        with socket.socket() as probe:
            probe.settimeout(0.3)
            if probe.connect_ex((url.hostname, url.port)) == 0:
                raise ValueError("Cierra la aplicación anterior antes de importar su instalación.")
    data.mkdir(parents=True, exist_ok=True, mode=0o700)
    with tempfile.TemporaryDirectory(prefix=".import-", dir=data) as temporary:
        staging = Path(temporary)
        snapshot(state, staging / "state")
        journal = source / ".coach_runtime/runs.sqlite3"
        if journal.exists():
            snapshot(journal, staging / "runs.sqlite3")
        target = data / "web/.wrangler/state"
        target.parent.mkdir(parents=True, exist_ok=True)
        # Existing state was checked to contain no player data. Keep it as a
        # recovery copy rather than deleting it during this one-time import.
        if target.exists():
            backup = data / "backups"
            backup.mkdir(exist_ok=True, mode=0o700)
            os.replace(
                target, backup / ("before-import-" + datetime.now(UTC).strftime("%Y%m%dT%H%M%S%fZ"))
            )
        os.replace(staging / "state", target)
        if (staging / "runs.sqlite3").exists():
            runtime = data / ".coach_runtime"
            runtime.mkdir(exist_ok=True, mode=0o700)
            os.replace(staging / "runs.sqlite3", runtime / "runs.sqlite3")
        configure(config_path(data))
        if settings.get("RIOT_API_KEY"):
            set_riot_key(data, settings["RIOT_API_KEY"])


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("operation", choices=("prepare", "serve", "key", "import"))
    parser.add_argument("--data-dir", type=Path, required=True)
    parser.add_argument("--version", default="development")
    parser.add_argument("--app-port", type=int, default=5173)
    parser.add_argument("--bridge-port", type=int, default=8767)
    parser.add_argument("--codex")
    parser.add_argument("--source", type=Path)
    args = parser.parse_args()
    data = args.data_dir.resolve()
    try:
        if args.operation == "prepare":
            prepare(data, args.version, args.app_port, args.bridge_port)
        elif args.operation == "key":
            set_riot_key(data, json.loads(sys.stdin.read(4096)).get("key"))
        elif args.operation == "import":
            if not args.source:
                raise ValueError("Falta la carpeta de la instalación anterior.")
            import_legacy(args.source, data)
        else:
            from coach_bridge.__main__ import main as serve

            settings = dotenv_values(config_path(data), interpolate=False)
            for key in ("SOLOQ_COACH_BRIDGE_TOKEN", "SOLOQ_COACH_APP_URL"):
                os.environ[key] = settings[key]
            bridge = urlsplit(settings["SOLOQ_COACH_BRIDGE_URL"])
            sys.argv = [
                "soloq-runtime",
                "--port",
                str(bridge.port),
                "--app-url",
                settings["SOLOQ_COACH_APP_URL"],
                "--runtime",
                str(data / ".coach_runtime"),
                "--codex",
                args.codex or "codex",
            ]
            serve()
    except (ValueError, OSError, sqlite3.Error) as error:
        print(str(error), file=sys.stderr)
        raise SystemExit(1) from None
