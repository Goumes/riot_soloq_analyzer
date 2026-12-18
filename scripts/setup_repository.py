#!/usr/bin/env python3
"""Instala el escáner fijado y activa los hooks locales sin cambiar identidad ni remotos."""

from __future__ import annotations

import hashlib
import io
import json
import os
import platform
import subprocess
import tarfile
import tempfile
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RELEASE = json.loads((ROOT / "scripts/gitleaks-release.json").read_text(encoding="utf-8"))


def git(*args: str) -> str:
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True).strip()


def install_scanner() -> Path:
    system = platform.system().lower()
    machine = platform.machine().lower()
    architecture = {"x86_64": "x64", "amd64": "x64", "aarch64": "arm64", "arm64": "arm64"}
    asset = RELEASE["assets"].get(f"{system}-{architecture.get(machine, machine)}")
    if not asset:
        raise RuntimeError(
            "Plataforma sin binario fijado de Gitleaks; revisa scripts/gitleaks-release.json."
        )
    binary_name = "gitleaks.exe" if system == "windows" else "gitleaks"
    target = ROOT / ".tools" / f"gitleaks-{RELEASE['version']}" / binary_name
    if target.is_file():
        version = subprocess.check_output([str(target), "version"], text=True).strip()
        if version == RELEASE["version"]:
            return target
    url = (
        f"https://github.com/gitleaks/gitleaks/releases/download/v{RELEASE['version']}/"
        f"{asset['filename']}"
    )
    print(f"Descargando Gitleaks {RELEASE['version']} desde su publicación oficial…", flush=True)
    request = urllib.request.Request(url, headers={"User-Agent": "SoloQ-Lab-repository-setup"})
    with urllib.request.urlopen(request, timeout=30) as response:
        archive = response.read(32 * 1024 * 1024 + 1)
    if len(archive) > 32 * 1024 * 1024:
        raise RuntimeError("La descarga supera el tamaño esperado.")
    if hashlib.sha256(archive).hexdigest() != asset["sha256"]:
        raise RuntimeError(
            "La huella SHA-256 de Gitleaks no coincide. No se ha instalado ni ejecutado."
        )
    # Extract only the expected binary, never paths or executable installers from the archive.
    if asset["filename"].endswith(".zip"):
        with zipfile.ZipFile(io.BytesIO(archive)) as source:
            contents = source.read(binary_name)
    else:
        with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as source:
            member = source.getmember(binary_name)
            if not member.isfile():
                raise RuntimeError("El binario descargado no es un archivo regular.")
            contents = source.extractfile(member).read()
    target.parent.mkdir(parents=True, exist_ok=True)
    handle, temporary = tempfile.mkstemp(dir=target.parent)
    try:
        with os.fdopen(handle, "wb") as output:
            output.write(contents)
        os.chmod(temporary, 0o755)
        os.replace(temporary, target)
    finally:
        Path(temporary).unlink(missing_ok=True)
    if subprocess.check_output([str(target), "version"], text=True).strip() != RELEASE["version"]:
        raise RuntimeError("El escáner no informa de la versión fijada.")
    return target


def main() -> None:
    if Path(git("rev-parse", "--show-toplevel")).resolve() != ROOT:
        raise RuntimeError("Ejecuta la preparación en el repositorio de SoloQ Lab.")
    current = subprocess.run(
        ["git", "config", "--get", "core.hooksPath"], cwd=ROOT, capture_output=True, text=True
    )
    configured = current.stdout.strip()
    custom = bool(configured) and configured != ".githooks"
    if not configured:
        if current.returncode != 1:
            raise RuntimeError("No se pudo determinar core.hooksPath.")
        hooks = ROOT / git("rev-parse", "--git-path", "hooks")
        custom = hooks.is_dir() and any(
            not path.name.endswith(".sample") and path.is_file() and os.access(path, os.X_OK)
            for path in hooks.iterdir()
        )
    if custom:
        raise RuntimeError(
            "Ya hay hooks personalizados. Intégralos antes de activar los de SoloQ Lab."
        )
    install_scanner()
    for name in ("pre-commit", "pre-push"):
        (ROOT / ".githooks" / name).chmod(0o755)
    git("config", "--local", "core.hooksPath", ".githooks")
    print(
        "Hooks de commit y push activos. "
        "Ejecuta npm run repo:check para auditar índice e historial."
    )


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError) as error:
        raise SystemExit(str(error)) from error
