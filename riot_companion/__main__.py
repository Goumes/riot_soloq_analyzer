"""Run on the same computer as the League client: python -m riot_companion."""

from __future__ import annotations

import argparse
import os
from pathlib import Path

from .config import DEFAULT_ORIGINS, DEFAULT_PORT, CompanionConfig
from .server import CompanionServer


def main() -> None:
    parser = argparse.ArgumentParser(description="Companion local de repeticiones de League Coach")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    parser.add_argument(
        "--origin", action="append", help="Origen exacto permitido; se puede repetir"
    )
    parser.add_argument("--lockfile", type=Path, help="Ruta del lockfile del cliente abierto")
    parser.add_argument(
        "--league-dir", type=Path, help="Directorio de League que contiene el lockfile"
    )
    args = parser.parse_args()
    options = {
        "port": args.port,
        "allowed_origins": tuple(args.origin or DEFAULT_ORIGINS),
        "lockfile": args.lockfile,
        "league_dir": args.league_dir,
    }
    if os.environ.get("RIOT_COMPANION_TOKEN"):
        options["pairing_token"] = os.environ["RIOT_COMPANION_TOKEN"]
    try:
        config = CompanionConfig(**options)
        server = CompanionServer(config)
    except (ValueError, OSError) as exc:
        parser.error(f"No se pudo iniciar el companion: {exc}")
    print(f"Companion: http://127.0.0.1:{config.port}")
    print(f"Orígenes permitidos: {', '.join(config.allowed_origins)}")
    # The only intentional display of the pairing token: local startup console.
    # It is a per-run secret, not the Riot API key or the League client password.
    print(f"Token de emparejamiento: {config.pairing_token}")
    print("Mantén esta consola abierta y copia el token en Ajustes de la aplicación.")
    try:
        server.serve_forever(poll_interval=0.5)
    except KeyboardInterrupt:
        print("\nCompanion detenido.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
