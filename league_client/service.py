"""Application-owned League operations, sharing the private runtime boundary."""

from __future__ import annotations

import sys
import threading
from dataclasses import replace
from pathlib import Path, PureWindowsPath
from typing import Any

from .config import LeagueConfig
from .errors import LeagueClientError
from .lcu import GameReference, LCUClient, ReplayContext


def installation_directory(value: Any) -> str | None:
    if value is None or value == "":
        return None
    if (
        not isinstance(value, str)
        or len(value) > 4096
        or any(character in value for character in "\x00\r\n")
        or value.startswith(("\\\\", "//"))
        or not (value.startswith("/") or PureWindowsPath(value).is_absolute())
    ):
        raise LeagueClientError(
            "invalid_installation", "Indica una carpeta local absoluta de League of Legends.", 400
        )
    return value


class LeagueService:
    def __init__(self, client: LCUClient | None = None, platform: str | None = None):
        self.client = client or LCUClient(LeagueConfig())
        self.platform = platform or sys.platform
        self._lock = threading.Lock()

    def dispatch(self, operation: str, data: dict[str, Any], match_id: str | None = None) -> dict:
        if set(data) - {"league_dir", "context"}:
            raise LeagueClientError("invalid_request", "Configuración local no válida.", 400)
        directory = installation_directory(data.get("league_dir"))
        if operation not in {"status", "availability", "download", "watch"}:
            raise LeagueClientError("invalid_request", "Operación de League no válida.", 400)
        raw_context = data.get("context", {})
        if not isinstance(raw_context, dict):
            raise LeagueClientError(
                "invalid_request", "El contexto de la partida no es válido.", 400
            )
        context = ReplayContext.parse(raw_context)
        if context is not None and operation in {"status", "watch"}:
            raise LeagueClientError("invalid_request", "Esta operación no admite contexto.", 400)
        if self.platform not in {"win32", "darwin"}:
            error = LeagueClientError(
                "unsupported_host",
                "Abre SoloQ Lab en Windows en el ordenador donde juegas a League. "
                "La integración con el cliente no está disponible desde WSL, Docker o un servidor.",
            )
            if operation == "status":
                return {"connected": False, "host_supported": False, **error.as_dict()}
            raise error
        with self._lock:
            # Keep the same client so changing the installation never resets limits.
            self.client.config = replace(
                self.client.config,
                league_dir=Path(directory) if directory else None,
                lockfile=None,
            )
            if operation == "status":
                return {**self.client.status(), "host_supported": True}
            reference = GameReference.parse(match_id or "")
            if operation == "availability":
                return self.client.availability(reference, context)
            if operation == "download":
                return self.client.download(reference, context)
            return self.client.watch(reference)
