"""Create a private Windows handoff, including consistent snapshots of user data."""

from __future__ import annotations

import os
import shutil
import socket
import sqlite3
import subprocess
import tempfile
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path, PurePosixPath
from urllib.parse import urlsplit
from zipfile import ZIP_DEFLATED, ZipFile

from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parents[1]


def snapshot_file(source: Path, destination: Path) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    if source.suffix in {".sqlite", ".sqlite3", ".db"}:
        with closing(sqlite3.connect(source.as_uri() + "?mode=ro", uri=True)) as original:
            with closing(sqlite3.connect(destination)) as copied:
                original.backup(copied)
                if copied.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                    raise ValueError("La copia de la base de datos no es íntegra.")
    else:
        if source.suffix.lower() == ".cmd":
            destination.write_bytes(
                source.read_bytes().replace(b"\r\n", b"\n").replace(b"\n", b"\r\n")
            )
        else:
            shutil.copyfile(source, destination)
    destination.chmod(0o600)


def create_archive(root: Path, sources: list[str], destination: Path) -> Path:
    root = root.resolve()
    private = root / "web/.dev.vars"
    if not private.is_file():
        raise ValueError("Falta web/.dev.vars para trasladar la configuración de la instalación.")
    destination.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    destination.parent.chmod(0o700)
    temporary_root = root / ".runtime"
    temporary_root.mkdir(exist_ok=True, mode=0o700)
    with tempfile.TemporaryDirectory(prefix="windows-handoff-", dir=temporary_root) as temporary:
        snapshot = Path(temporary)
        for name in sources:
            relative = PurePosixPath(name)
            if relative.is_absolute() or ".." in relative.parts:
                raise ValueError("Ruta de código no válida para el paquete.")
            if any(
                part in {".git", ".codex", ".aws", "node_modules", "backups", ".runtime"}
                for part in relative.parts
            ):
                raise ValueError("El paquete contiene una ruta privada no autorizada.")
            source = root / name
            if source.is_symlink():
                raise ValueError("El paquete no admite enlaces simbólicos.")
            if source.is_file():
                snapshot_file(source, snapshot / name)
        snapshot_file(private, snapshot / "web/.dev.vars")
        # Provider caches and logs contain host-specific state. Only our recovery
        # journal accompanies the canonical player data to the new installation.
        journal = root / ".coach_runtime/runs.sqlite3"
        if journal.is_file() and not journal.is_symlink():
            snapshot_file(journal, snapshot / ".coach_runtime/runs.sqlite3")
        for directory in ("web/.wrangler/state",):
            state = root / directory
            if not state.exists():
                continue
            for source in state.rglob("*"):
                if (
                    not source.is_file()
                    or source.is_symlink()
                    or source.name.endswith(("-wal", "-shm", ".tmp"))
                    or source.suffix in {".log", ".jsonl"}
                ):
                    continue
                snapshot_file(source, snapshot / source.relative_to(root))
        (snapshot / "LEEME-WINDOWS.txt").write_text(
            "SoloQ Lab para Windows\n\n"
            "1. Extrae todo el ZIP en una carpeta nueva de tu ordenador.\n"
            "2. Instala SoloQ Lab desde las Releases de GitHub.\n"
            "3. En Datos y conexiones, pulsa Importar instalación anterior "
            "y selecciona esta carpeta.\n"
            "El instalador incluye los runtimes necesarios. "
            "No ejecutes scripts ni instales Node o Python.\n"
            "League debe estar abierto en este mismo equipo.\n"
            "El coaching puede pedir que inicies sesión con ChatGPT desde la propia web.\n\n"
            "Incluye tu historial, objetivos, conversaciones y configuración privada de Riot.\n"
            "Conserva este paquete como copia privada; no lo publiques ni lo subas a Git.\n",
            encoding="utf-8",
        )
        temporary_zip = snapshot / "handoff.zip"
        with ZipFile(temporary_zip, "w", compression=ZIP_DEFLATED) as archive:
            for source in sorted(snapshot.rglob("*")):
                if source.is_file() and source != temporary_zip:
                    archive.write(source, "SoloQ Lab/" + source.relative_to(snapshot).as_posix())
        temporary_zip.chmod(0o600)
        os.replace(temporary_zip, destination)
    return destination


def main() -> None:
    settings = dotenv_values(ROOT / "web/.dev.vars", interpolate=False)
    url = urlsplit(settings.get("SOLOQ_COACH_APP_URL") or "http://127.0.0.1:5173")
    with socket.socket() as probe:
        probe.settimeout(0.3)
        if probe.connect_ex((url.hostname or "127.0.0.1", url.port or 5173)) == 0:
            raise SystemExit("Detén SoloQ Lab antes de preparar el traslado de sus datos.")
    sources = subprocess.check_output(
        ["git", "ls-files", "--cached", "-z"], cwd=ROOT, text=True
    ).split("\0")
    destination = (
        ROOT
        / "backups"
        / ("windows-" + datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ"))
        / "SoloQ-Lab-Windows.zip"
    )
    create_archive(ROOT, [source for source in sources if source], destination)
    print(f"Paquete privado preparado: {destination.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
