from __future__ import annotations

import argparse
import os
import signal
from pathlib import Path

from .config import Config
from .server import create_server
from .service import CoachService


def main():
    parser = argparse.ArgumentParser(
        description="Puente privado de SoloQ Lab con Codex autenticado mediante ChatGPT"
    )
    parser.add_argument(
        "--app-url", default=os.environ.get("SOLOQ_COACH_APP_URL", "http://127.0.0.1:5173")
    )
    parser.add_argument("--port", type=int, default=8767)
    parser.add_argument("--runtime", type=Path, default=Path(".coach_runtime"))
    parser.add_argument("--codex", default="codex")
    parser.add_argument("--managed-auth", action="store_true")
    parser.add_argument("--desktop", action="store_true")
    args = parser.parse_args()
    try:
        config = Config(
            os.environ.get("SOLOQ_COACH_BRIDGE_TOKEN", ""),
            args.app_url,
            args.port,
            args.runtime,
            args.codex,
            args.managed_auth or args.desktop,
            args.desktop,
        )
    except ValueError as exc:
        parser.error(str(exc))
    service = CoachService(config)
    server = create_server(config, service)

    def terminate(_signum, _frame):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, terminate)
    print(
        f"Coach local de SoloQ Lab en http://127.0.0.1:{server.server_port}.",
        flush=True,
    )
    try:
        server.serve_forever(poll_interval=0.5)
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        service.close()


if __name__ == "__main__":
    main()
