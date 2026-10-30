"""Validated startup configuration and explicit local-client discovery."""

from __future__ import annotations

import os
import re
import secrets
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlsplit

DEFAULT_PORT = 8766
DEFAULT_ORIGINS = ("http://localhost:5173", "http://127.0.0.1:5173")


def normalize_origin(value: str) -> str:
    """Accept a single exact HTTP loopback or HTTPS web origin, never a pattern."""
    parsed = urlsplit(value)
    try:
        port = parsed.port
    except ValueError as exc:
        raise ValueError("El puerto del origen no es válido.") from exc
    if (
        parsed.scheme not in {"http", "https"}
        or not parsed.hostname
        or parsed.username is not None
        or parsed.password is not None
        or parsed.query
        or parsed.fragment
        or parsed.path not in {"", "/"}
        or "*" in value
        or any(c.isspace() for c in value)
        or (port is not None and not 1 <= port <= 65535)
    ):
        raise ValueError("Indica un origen exacto, por ejemplo https://coach.example.com.")
    if parsed.scheme == "http" and parsed.hostname not in {"localhost", "127.0.0.1", "::1"}:
        raise ValueError("HTTP solo se permite para aplicaciones en loopback; usa HTTPS.")
    host = parsed.hostname.lower()
    if ":" in host:
        host = f"[{host}]"
    if port is not None and port != (443 if parsed.scheme == "https" else 80):
        host += f":{port}"
    return f"{parsed.scheme}://{host}"


@dataclass(frozen=True)
class CompanionConfig:
    port: int = DEFAULT_PORT
    allowed_origins: tuple[str, ...] = DEFAULT_ORIGINS
    pairing_token: str = field(default_factory=lambda: secrets.token_urlsafe(32), repr=False)
    lockfile: Path | None = None
    league_dir: Path | None = None

    def __post_init__(self) -> None:
        if isinstance(self.port, bool) or not 1 <= self.port <= 65535:
            raise ValueError("El puerto debe estar entre 1 y 65535.")
        if not self.allowed_origins:
            raise ValueError("Configura al menos un origen permitido.")
        object.__setattr__(
            self,
            "allowed_origins",
            tuple(dict.fromkeys(map(normalize_origin, self.allowed_origins))),
        )
        if not re.fullmatch(r"[A-Za-z0-9_-]{32,256}", self.pairing_token):
            raise ValueError(
                "El token de emparejamiento debe tener al menos 32 caracteres sin espacios."
            )


def lockfile_candidates(config: CompanionConfig) -> list[Path]:
    """Only inspect known installation locations; never scan processes or disks."""
    if config.lockfile is not None:
        return [config.lockfile.expanduser()]
    if os.environ.get("LEAGUE_LOCKFILE"):
        return [Path(os.environ["LEAGUE_LOCKFILE"]).expanduser()]
    if config.league_dir is not None:
        return [config.league_dir.expanduser() / "lockfile"]
    home = Path.home()
    candidates = [
        Path("C:/Riot Games/League of Legends/lockfile"),
        Path("D:/Riot Games/League of Legends/lockfile"),
        Path("/Applications/League of Legends.app/Contents/LoL/lockfile"),
        home / "Applications/League of Legends.app/Contents/LoL/lockfile",
        home / ".wine/drive_c/Riot Games/League of Legends/lockfile",
        home / "Games/league-of-legends/drive_c/Riot Games/League of Legends/lockfile",
    ]
    for variable in ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"):
        if os.environ.get(variable):
            candidates.append(Path(os.environ[variable]) / "Riot Games/League of Legends/lockfile")
    return list(dict.fromkeys(candidates))
