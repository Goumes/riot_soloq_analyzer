#!/usr/bin/env python3
"""Construye la descarga del companion desde su código fuente activo."""

from __future__ import annotations

import os
import runpy
import tempfile
import tomllib
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
DESTINATION = ROOT / "web" / "public" / "downloads" / "soloq-companion.zip"


def build() -> Path:
    project = tomllib.loads((ROOT / "pyproject.toml").read_text(encoding="utf-8"))["project"]
    version = runpy.run_path(str(ROOT / "riot_companion/__init__.py"))["__version__"]
    dependencies = [item for item in project["dependencies"] if item.startswith("requests")]
    if len(dependencies) != 1:
        raise ValueError("La dependencia de requests del companion debe estar declarada una vez.")
    files = {
        path.relative_to(ROOT).as_posix(): path.read_bytes()
        for path in sorted((ROOT / "riot_companion").rglob("*.py"))
        if not path.is_symlink()
    }
    files["requirements.txt"] = ("\n".join(dependencies) + "\n").encode()
    files["REPETICIONES.md"] = (ROOT / "docs" / "replays.md").read_bytes()
    files["LEEME.txt"] = (
        f"SoloQ Lab Companion {version}\n\n"
        "Ejecuta este servicio en el ordenador donde tienes League of Legends.\n"
        f"Requiere Python {project['requires-python']}.\n\n"
        "1. Extrae todos los archivos en una carpeta.\n"
        "2. Abre una terminal en esa carpeta.\n"
        "3. Instala: python -m pip install -r requirements.txt\n"
        "4. Abre League hasta ver Jugar y la lista de amigos; Riot Client solo no basta.\n"
        "5. Ejecuta: python -m riot_companion --origin http://127.0.0.1:5173\n"
        "6. Copia el token de la consola en los ajustes de repeticiones de la web.\n\n"
        "Si accedes a la web por otra dirección, usa su origen exacto en --origin.\n"
        "Si no detecta LoL, añade --league-dir seguido de su carpeta de instalación.\n"
        "Consulta REPETICIONES.md para opciones y resolución de problemas.\n"
    ).encode()
    DESTINATION.parent.mkdir(parents=True, exist_ok=True)
    handle, temporary = tempfile.mkstemp(suffix=".zip", dir=DESTINATION.parent)
    os.close(handle)
    try:
        with ZipFile(temporary, "w", compression=ZIP_DEFLATED) as archive:
            for name, contents in sorted(files.items()):
                entry = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
                entry.compress_type = ZIP_DEFLATED
                entry.external_attr = 0o100644 << 16
                archive.writestr(entry, contents)
        os.chmod(temporary, 0o644)
        os.replace(temporary, DESTINATION)
    finally:
        Path(temporary).unlink(missing_ok=True)
    return DESTINATION


if __name__ == "__main__":
    print(build().relative_to(ROOT))
