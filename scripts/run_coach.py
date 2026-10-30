#!/usr/bin/env python3
"""Arranca el puente con las mismas URLs y secreto que utiliza la aplicación web."""

from __future__ import annotations

import os
import sys
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parents[1]


def main() -> None:
    settings = dotenv_values(ROOT / "web" / ".dev.vars", interpolate=False)
    for name in ("SOLOQ_COACH_BRIDGE_TOKEN", "SOLOQ_COACH_BRIDGE_URL", "SOLOQ_COACH_APP_URL"):
        if settings.get(name):
            os.environ.setdefault(name, settings[name])
    bridge = urlsplit(os.environ.get("SOLOQ_COACH_BRIDGE_URL", "http://127.0.0.1:8767"))
    app_url = os.environ.get("SOLOQ_COACH_APP_URL", "http://127.0.0.1:5173")
    os.chdir(ROOT)
    os.execv(
        sys.executable,
        [
            sys.executable,
            "-m",
            "coach_bridge",
            "--port",
            str(bridge.port or 8767),
            "--app-url",
            app_url,
            "--runtime",
            str(ROOT / ".coach_runtime"),
            *sys.argv[1:],
        ],
    )


if __name__ == "__main__":
    main()
