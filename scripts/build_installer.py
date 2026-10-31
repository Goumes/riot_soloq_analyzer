"""Stage only redistributable application code and native Windows runtimes."""

from __future__ import annotations

import hashlib
import io
import json
import os
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]


def stage() -> None:
    if sys.platform != "win32":
        raise SystemExit("El instalador se construye en Windows, también desde GitHub Actions.")
    build = ROOT / ".build"
    build.mkdir(exist_ok=True)
    native = build / "native"
    native.mkdir(exist_ok=True)
    node = json.loads((ROOT / "desktop/node-runtime.json").read_text())
    request = urllib.request.Request(
        f"https://nodejs.org/dist/{node['version']}/{node['archive']}",
        headers={"User-Agent": "SoloQ-Lab-installer-build"},
    )
    with urllib.request.urlopen(request, timeout=120) as response:
        archive = response.read(80 * 1024 * 1024 + 1)
    if len(archive) > 80 * 1024 * 1024 or hashlib.sha256(archive).hexdigest() != node["sha256"]:
        raise SystemExit("La huella del runtime oficial de Node no coincide.")
    node_directory = native / "node"
    node_directory.mkdir(exist_ok=True)
    with ZipFile(io.BytesIO(archive)) as source:
        prefix = node["archive"].removesuffix(".zip")
        for name in ("node.exe", "LICENSE"):
            (node_directory / name).write_bytes(source.read(prefix + "/" + name))
    subprocess.run(
        [
            sys.executable,
            "-m",
            "PyInstaller",
            "--noconfirm",
            "--clean",
            "--noupx",
            "--name",
            "soloq-runtime",
            "--onedir",
            "--console",
            "--paths",
            str(ROOT),
            "--distpath",
            str(native),
            "--workpath",
            str(build / "pyinstaller"),
            "--specpath",
            str(build),
            str(ROOT / "desktop/runtime_entry.py"),
        ],
        check=True,
        cwd=ROOT,
    )
    codex = ROOT / "node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin"
    if not (codex / "codex.exe").is_file():
        raise SystemExit("Falta Codex para Windows x64; ejecuta npm ci en Windows x64.")
    shutil.copytree(codex, native / "codex", dirs_exist_ok=True)
    web = build / "web"
    if web.exists():
        shutil.rmtree(web)
    # No broad copy of the project: these explicit directories are the entire
    # runtime payload. In particular .dev.vars and .wrangler never enter it.
    shutil.copytree(ROOT / "web/dist", web / "dist")
    shutil.copytree(ROOT / "web/drizzle", web / "drizzle")
    shutil.copytree(ROOT / "desktop/runtime/node_modules", web / "node_modules")
    scripts = web / "scripts"
    scripts.mkdir()
    for name in ("runtime-env.mjs", "migration-plan.mjs", "migrate.mjs", "start-server.mjs"):
        shutil.copyfile(ROOT / "web/scripts" / name, scripts / name)
    (web / "package.json").write_text('{"type":"module","private":true}', encoding="utf-8")
    # Deploy the VC runtime app-locally so workerd and Codex also work on a clean
    # Windows installation without asking the user to install a redistributable.
    vswhere = (
        Path(os.environ.get("ProgramFiles(x86)", "C:/Program Files (x86)"))
        / "Microsoft Visual Studio/Installer/vswhere.exe"
    )
    installation = subprocess.check_output(
        [
            str(vswhere),
            "-latest",
            "-products",
            "*",
            "-property",
            "installationPath",
        ],
        text=True,
    ).strip()
    crt_directories = sorted(
        (Path(installation) / "VC/Redist/MSVC").glob("*/x64/Microsoft.VC*.CRT")
    )
    if not crt_directories:
        raise SystemExit(
            "Falta el runtime redistribuible de Visual C++ en la máquina de compilación."
        )
    workerd = next((web / "node_modules/@cloudflare/workerd-windows-64").rglob("workerd.exe"))
    for dll in crt_directories[-1].glob("*.dll"):
        shutil.copyfile(dll, workerd.parent / dll.name)
        shutil.copyfile(dll, native / "codex" / dll.name)
        shutil.copyfile(dll, node_directory / dll.name)
    for path in build.rglob("*"):
        if path.is_file() and (
            path.name.startswith((".dev.vars", ".env"))
            or path.suffix in {".sqlite", ".sqlite3", ".db", ".rofl"}
        ):
            raise SystemExit(
                "El contenido preparado incluye un archivo privado; no se empaquetará."
            )


if __name__ == "__main__":
    stage()
