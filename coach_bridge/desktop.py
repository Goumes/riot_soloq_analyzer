"""Private configuration, backups and migration for the installed desktop app."""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import sqlite3
import sys
import tempfile
from contextlib import closing, contextmanager
from datetime import UTC, datetime
from pathlib import Path, PurePosixPath
from urllib.parse import urlsplit
from zipfile import BadZipFile, ZipFile

from dotenv import dotenv_values

from scripts.configure_coach import configure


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
            if "app_meta" in tables:
                draft_keys = {
                    "workspace:coach.chatDraft",
                    "workspace:coach.manualQuestion",
                    "workspace:coach.manualTitle",
                    "workspace:coach.manualResponse",
                    "workspace:forms.drafts",
                }
                for key, value in db.execute(
                    "SELECT key,value FROM app_meta WHERE key LIKE 'workspace:%'"
                ):
                    if key in draft_keys and has_draft(json.loads(value)):
                        raise ValueError(
                            "La aplicación contiene borradores de texto. "
                            "Guárdalos o vacíalos en la interfaz antes de importar."
                        )


def has_draft(value: object) -> bool:
    if isinstance(value, dict):
        return any(has_draft(item) for item in value.values())
    return isinstance(value, str) and bool(value.strip())


IMPORT_PATHS = ("web/.wrangler/state", "web/.dev.vars", ".coach_runtime/runs.sqlite3")
MISSING_DATA = (
    "No hay una copia de datos de SoloQ Lab en esta carpeta. "
    "El código descargado de GitHub no incluye tus bases de datos ni credenciales. "
    "Selecciona el ZIP privado de respaldo o la instalación que utilizabas anteriormente."
)


def installation_root(selected: Path) -> Path:
    candidates = [selected, selected / "storage"]
    if selected.name == "web":
        candidates.append(selected.parent)
    exact = [path for path in candidates if (path / IMPORT_PATHS[0]).is_dir()]
    if exact:
        return exact[0].resolve()
    # ZIP extraction tools may add one or two enclosing folders.
    nested = {
        path.parent.parent.parent.resolve()
        for pattern in ("*/web/.wrangler/state", "*/*/web/.wrangler/state")
        for path in selected.glob(pattern)
        if path.is_dir()
    }
    if len(nested) == 1:
        return nested.pop()
    if nested:
        raise ValueError(
            "Hay varias instalaciones; selecciona la carpeta concreta de una de ellas."
        )
    raise ValueError(MISSING_DATA)


@contextmanager
def installation_source(selected: Path):
    selected = selected.resolve()
    if selected.is_dir():
        yield installation_root(selected)
        return
    if not selected.is_file():
        raise ValueError(MISSING_DATA)
    try:
        with (
            ZipFile(selected) as archive,
            tempfile.TemporaryDirectory(prefix="soloq-import-") as temporary,
        ):
            root = Path(temporary)
            entries = archive.infolist()
            if len(entries) > 100_000 or sum(item.file_size for item in entries) > 2 * 1024**3:
                raise ValueError("La copia ZIP supera el tamaño admitido (2 GB).")
            for entry in entries:
                name = PurePosixPath(entry.filename.replace("\\", "/"))
                if name.is_absolute() or ".." in name.parts or any(":" in p for p in name.parts):
                    raise ValueError("La copia ZIP contiene rutas no válidas.")
                if (entry.external_attr >> 16) & 0o170000 == 0o120000:
                    raise ValueError("La copia ZIP contiene enlaces; utiliza la carpeta original.")
                if entry.is_dir():
                    continue
                # Extract data only, never executable code, authentication caches or logs.
                if not any(
                    ("/" + name.as_posix()).endswith("/" + item)
                    or "/" + item + "/" in "/" + name.as_posix()
                    for item in IMPORT_PATHS
                ):
                    continue
                destination = root.joinpath(*name.parts)
                destination.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
                with archive.open(entry) as original, destination.open("wb") as copied:
                    shutil.copyfileobj(original, copied)
                destination.chmod(0o600)
            yield installation_root(root)
    except BadZipFile as error:
        raise ValueError("El archivo no es una copia ZIP válida o está dañado.") from error


def import_summary(source: Path) -> dict[str, int]:
    summary = {"accounts": 0, "matches": 0}
    found = False
    for path in (source / IMPORT_PATHS[0] / "v3/d1").rglob("*.sqlite"):
        if path.name == "metadata.sqlite":
            continue
        with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as db:
            if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                raise ValueError("La base de datos de la copia está dañada.")
            tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master")}
            if not {"matches", "app_meta"}.issubset(tables):
                continue
            found = True
            summary["matches"] += db.execute("SELECT count(*) FROM matches").fetchone()[0]
            if "profiles" in tables:
                summary["accounts"] += db.execute(
                    "SELECT count(*) FROM profiles WHERE puuid IS NOT NULL"
                ).fetchone()[0]
            else:
                summary["accounts"] += db.execute(
                    "SELECT count(*) FROM app_meta WHERE key='player'"
                ).fetchone()[0]
    if not found:
        raise ValueError(MISSING_DATA)
    settings = dotenv_values(config_path(source), interpolate=False)
    if settings.get("RIOT_API_KEY") and not re.fullmatch(
        r"RGAPI-[A-Za-z0-9-]{20,120}", settings["RIOT_API_KEY"]
    ):
        raise ValueError("La instalación anterior no contiene una clave de Riot válida.")
    return summary


def check_import(source: Path, data: Path) -> dict[str, int]:
    with installation_source(source) as root:
        target = data.resolve()
        if root == target or root in target.parents or target in root.parents:
            raise ValueError("Selecciona otra instalación; no se puede importar sobre sí misma.")
        assert_empty(target)
        return import_summary(root)


def remove_import_path(path: Path) -> None:
    if path.is_dir():
        shutil.rmtree(path)
    else:
        path.unlink(missing_ok=True)


def import_legacy(source: Path, data: Path) -> dict[str, int]:
    check_import(source, data)
    data = data.resolve()
    data.mkdir(parents=True, exist_ok=True, mode=0o700)
    with (
        installation_source(source) as root,
        tempfile.TemporaryDirectory(prefix=".import-", dir=data) as temporary,
    ):
        staging = Path(temporary)
        snapshot(root / IMPORT_PATHS[0], staging / IMPORT_PATHS[0])
        snapshot(root / IMPORT_PATHS[2], staging / IMPORT_PATHS[2])
        snapshot(config_path(data), config_path(staging))
        configure(config_path(staging))
        settings = dotenv_values(config_path(root), interpolate=False)
        if settings.get("RIOT_API_KEY"):
            set_riot_key(staging, settings["RIOT_API_KEY"])
        summary = import_summary(staging)
        backup = (
            data / "backups" / ("before-import-" + datetime.now(UTC).strftime("%Y%m%dT%H%M%S%fZ"))
        )
        paths = [name for name in IMPORT_PATHS if (staging / name).exists()]
        if any((data / name).exists() for name in paths):
            backup.mkdir(parents=True, mode=0o700)
        for name in paths:
            snapshot(data / name, backup / name)
        try:
            for name in paths:
                target = data / name
                target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
                remove_import_path(target)
                os.replace(staging / name, target)
        except OSError:
            for name in paths:
                remove_import_path(data / name)
                snapshot(backup / name, data / name)
            raise
        return summary


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "operation", choices=("prepare", "serve", "key", "import", "inspect-import")
    )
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
        elif args.operation in {"import", "inspect-import"}:
            if not args.source:
                raise ValueError("Falta la carpeta de la instalación anterior.")
            operation = import_legacy if args.operation == "import" else check_import
            print(json.dumps(operation(args.source, data)))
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
                "--managed-auth",
            ]
            serve()
    except (ValueError, OSError, sqlite3.Error) as error:
        print(str(error), file=sys.stderr)
        raise SystemExit(1) from None
