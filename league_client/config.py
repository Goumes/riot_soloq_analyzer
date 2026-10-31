"""Local League installation discovery, owned by the application's runtime."""

from __future__ import annotations

import json
import os
import sys
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class LeagueConfig:
    lockfile: Path | None = None
    league_dir: Path | None = None


def _registered_lockfiles() -> list[Path]:
    """Read Riot's local installation index; never enumerate disks or processes."""
    manifests: list[Path] = []
    program_data = os.environ.get("PROGRAMDATA") or os.environ.get("ProgramData")
    if program_data or sys.platform == "win32":
        manifests.append(
            Path(program_data or "C:/ProgramData") / "Riot Games/RiotClientInstalls.json"
        )
    if sys.platform == "darwin":
        manifests.append(Path("/Users/Shared/Riot Games/RiotClientInstalls.json"))
    candidates: list[Path] = []
    for manifest in manifests:
        try:
            with manifest.open("r", encoding="utf-8-sig") as handle:
                raw = handle.read(65537)
            if len(raw) > 65536:
                continue
            value = json.loads(raw)
            associated = value.get("associated_client") if isinstance(value, dict) else None
            if not isinstance(associated, dict) or len(associated) > 128:
                continue
            # The keys identify installed games; values point to Riot Client,
            # whose lockfile is a different API and must never be used here.
            for installation in associated:
                if (
                    not isinstance(installation, str)
                    or len(installation) > 4096
                    or any(c in installation for c in "\x00\r\n")
                ):
                    continue
                normalized = installation.replace("\\", "/")
                if normalized.startswith("//"):
                    continue
                path = Path(normalized)
                if not path.is_absolute():
                    continue
                if path.name.casefold() == "leagueclient.exe":
                    candidates.append(path.parent / "lockfile")
                elif (path / "LeagueClient.exe").is_file():
                    candidates.append(path / "lockfile")
                elif (
                    path.name.endswith(".app") and (path / "Contents/LoL/LeagueClient.app").is_dir()
                ):
                    candidates.append(path / "Contents/LoL/lockfile")
        except (OSError, ValueError, UnicodeError, RecursionError):
            # Stale, inaccessible or partially-written metadata is not a reason
            # to stop checking the conventional paths or an explicit override.
            continue
    return candidates


def lockfile_candidates(config: LeagueConfig) -> list[Path]:
    """Inspect Riot's installation index and known paths, or one explicit override."""
    if config.lockfile is not None:
        return [config.lockfile.expanduser()]
    if config.league_dir is not None:
        return [config.league_dir.expanduser() / "lockfile"]
    home = Path.home()
    candidates = [
        *_registered_lockfiles(),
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
