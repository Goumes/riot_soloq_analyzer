#!/usr/bin/env python3
"""Configura la conexión privada entre SoloQ Lab y Codex sin imprimir credenciales."""

from __future__ import annotations

import argparse
import json
import os
import re
import secrets
import tempfile
from io import StringIO
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parents[1]


def local_url(value: str) -> str:
    parsed = urlsplit(value)
    if (
        parsed.scheme != "http"
        or parsed.hostname not in {"127.0.0.1", "localhost", "::1"}
        or parsed.username
        or parsed.password
        or parsed.path not in {"", "/"}
        or parsed.query
        or parsed.fragment
        or not parsed.port
    ):
        raise ValueError("Utiliza una URL HTTP de loopback con puerto y sin ruta.")
    return value.rstrip("/")


def configure(path: Path, app_url: str | None = None, bridge_url: str | None = None) -> bool:
    old = path.read_text(encoding="utf-8") if path.exists() else ""
    settings = dotenv_values(stream=StringIO(old), interpolate=False)
    token = settings.get("SOLOQ_COACH_BRIDGE_TOKEN") or secrets.token_urlsafe(48)
    if len(token) < 32 or any(character.isspace() for character in token):
        raise ValueError("El secreto del puente requiere 32 caracteres sin espacios.")
    updates = {
        "SOLOQ_COACH_BRIDGE_TOKEN": token,
        "SOLOQ_COACH_BRIDGE_URL": local_url(
            bridge_url or settings.get("SOLOQ_COACH_BRIDGE_URL") or "http://127.0.0.1:8767"
        ),
        "SOLOQ_COACH_APP_URL": local_url(
            app_url or settings.get("SOLOQ_COACH_APP_URL") or "http://127.0.0.1:5173"
        ),
    }
    updated = old
    for retired in ("SOLOQ_COMPANION_URL", "RIOT_COMPANION_TOKEN"):
        updated = re.sub(rf"^(?:export\s+)?{retired}\s*=.*\n?", "", updated, flags=re.MULTILINE)
    for key, value in updates.items():
        line = f"{key}={json.dumps(value, ensure_ascii=False)}"
        pattern = re.compile(rf"^(?:export\s+)?{key}\s*=.*$", re.MULTILINE)
        if pattern.search(updated):
            updated = pattern.sub(lambda _, replacement=line: replacement, updated)
        else:
            updated = updated.rstrip("\n") + "\n" + line + "\n"
    path.parent.mkdir(parents=True, exist_ok=True)
    if updated != old:
        handle, temporary = tempfile.mkstemp(prefix=".dev.vars.", dir=path.parent, text=True)
        try:
            with os.fdopen(handle, "w", encoding="utf-8") as output:
                output.write(updated)
                output.flush()
                os.fsync(output.fileno())
            os.replace(temporary, path)
        finally:
            Path(temporary).unlink(missing_ok=True)
    path.chmod(0o600)
    return updated != old


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app-url")
    parser.add_argument("--bridge-url")
    parser.add_argument("--print-urls", action="store_true")
    args = parser.parse_args()
    configure(ROOT / "web" / ".dev.vars", args.app_url, args.bridge_url)
    if args.print_urls:
        settings = dotenv_values(ROOT / "web" / ".dev.vars", interpolate=False)
        print(
            json.dumps(
                {
                    "app_url": settings["SOLOQ_COACH_APP_URL"],
                    "bridge_url": settings["SOLOQ_COACH_BRIDGE_URL"],
                }
            )
        )
    else:
        print("Conexión privada del coach configurada. Las claves existentes se han conservado.")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError) as error:
        raise SystemExit(str(error)) from error
