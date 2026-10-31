"""A narrow League Client API adapter with no public-network replay requests."""

from __future__ import annotations

import math
import os
import re
import threading
import time
import warnings
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Protocol

import requests
from urllib3.exceptions import InsecureRequestWarning

from .config import CompanionConfig, lockfile_candidates
from .errors import CompanionError
from .replay_policy import ReplayAvailability, availability

PLATFORM_REGIONS = {
    "BR1": "BR",
    "EUN1": "EUNE",
    "EUW1": "EUW",
    "JP1": "JP",
    "KR": "KR",
    "LA1": "LAN",
    "LA2": "LAS",
    "NA1": "NA",
    "OC1": "OCE",
    "TR1": "TR",
    "RU": "RU",
    "PH2": "PH",
    "SG2": "SG",
    "TH2": "TH",
    "TW2": "TW",
    "VN2": "VN",
    "ME1": "ME",
}
MATCH_PATTERN = re.compile(r"(?:(?P<platform>[A-Z0-9]+)_)?(?P<game_id>[1-9][0-9]{0,19})\Z")


@dataclass(frozen=True)
class GameReference:
    match_id: str
    game_id: str
    platform: str | None

    @classmethod
    def parse(cls, value: str) -> GameReference:
        match = MATCH_PATTERN.fullmatch(value)
        if (
            match is None
            or int(match["game_id"]) > 2**64 - 1
            or (match["platform"] is not None and match["platform"] not in PLATFORM_REGIONS)
        ):
            raise CompanionError(
                "invalid_match_id",
                "Usa un match ID como EUW1_1234567890 o su game ID numérico.",
                400,
            )
        return cls(value, match["game_id"], match["platform"])


@dataclass(frozen=True)
class LCUCredentials:
    port: int
    password: str = field(repr=False)


def read_credentials(path: Path) -> LCUCredentials:
    try:
        with path.open("r", encoding="utf-8") as handle:
            raw = handle.read(4097).strip()
        if len(raw) > 4096:
            raise ValueError
        name, pid, port, password, protocol = raw.split(":")
        if (
            name != "LeagueClient"
            or int(pid) <= 0
            or not 1 <= int(port) <= 65535
            or protocol != "https"
            or not password
            or len(password) > 512
            or any(c.isspace() for c in password)
        ):
            raise ValueError
    except (OSError, ValueError, UnicodeError) as exc:
        raise CompanionError(
            "invalid_lockfile", "El lockfile del cliente no es legible o todavía no es válido."
        ) from exc
    return LCUCredentials(int(port), password)


class ReplayMetadata(ReplayAvailability):
    match_id: str
    game_id: str
    state: str
    download_progress: float | None
    download_percent: float | None
    game_version: str | None
    error_code: str | None
    downloaded: bool
    retry_after_seconds: int


@dataclass(frozen=True)
class ReplayContext:
    """Metadata supplied by our Match V5 export, never a URL or file path."""

    game_version: str
    queue_id: int
    game_end: int | None = None

    @classmethod
    def parse(cls, body: dict[str, Any]) -> ReplayContext | None:
        if not body:
            return None
        version, queue, end = body.get("game_version"), body.get("queue_id"), body.get("game_end")
        if (
            not set(body).issubset({"game_version", "queue_id", "game_end"})
            or not isinstance(version, str)
            or not re.fullmatch(r"\d{1,3}(?:\.\d{1,8}){1,3}", version)
            or isinstance(queue, bool)
            or not isinstance(queue, int)
            or not 0 <= queue <= 99999
            or (
                end is not None
                and (isinstance(end, bool) or not isinstance(end, int) or not 0 < end < 2**63)
            )
        ):
            raise CompanionError(
                "invalid_replay_context",
                "Envía {} o game_version y queue_id; game_end en milisegundos es opcional.",
                400,
            )
        return cls(version, queue, end)

    def as_lcu_payload(self) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "gameVersion": self.game_version,
            "queueId": self.queue_id,
            "gameType": "MATCHED_GAME",
        }
        if self.game_end is not None:
            payload["gameEnd"] = self.game_end
        return payload


class ReplayGateway(Protocol):
    def status(self) -> dict[str, Any]: ...
    def metadata(self, match: GameReference) -> ReplayMetadata: ...
    def availability(
        self, match: GameReference, context: ReplayContext | None = None
    ) -> ReplayMetadata: ...
    def download(
        self, match: GameReference, context: ReplayContext | None = None
    ) -> dict[str, Any]: ...
    def watch(self, match: GameReference) -> dict[str, Any]: ...


class LCUClient:
    """Credentials are re-read on each request so restarting League needs no restart.

    TLS verification is disabled solely for a literal loopback HTTPS URL read
    from the local lockfile. Redirects, proxies and environment auth are disabled.
    No browser-supplied host, path, credentials or command is accepted.
    """

    def __init__(self, config: CompanionConfig, session: requests.Session | None = None) -> None:
        self.config = config
        self.session = session or requests.Session()
        self.session.trust_env = False
        self._lock = threading.Lock()
        self._download_times: list[float] = []
        self._last_actions: dict[tuple[str, str], float] = {}
        self._download_retry_until = 0.0

    def _credentials(self) -> LCUCredentials:
        explicit = bool(
            self.config.lockfile or os.environ.get("LEAGUE_LOCKFILE") or self.config.league_dir
        )
        failure: CompanionError | None = None
        for path in lockfile_candidates(self.config):
            try:
                if path.is_file():
                    return read_credentials(path)
            except (CompanionError, OSError) as exc:
                failure = (
                    exc
                    if isinstance(exc, CompanionError)
                    else CompanionError(
                        "invalid_lockfile", "No se puede leer el archivo de conexión de League."
                    )
                )
                if explicit:
                    raise failure from None
        if failure is not None:
            raise failure
        raise CompanionError(
            "client_not_running",
            (
                "No se encuentra el lockfile en la ruta configurada. Comprueba --lockfile o "
                "--league-dir y mantén abierto el cliente de League of Legends."
                if explicit
                else "El Companion está enlazado, pero no encuentra League of Legends. "
                "Debe ejecutarse en el mismo ordenador que LoL, con su pantalla de Jugar abierta. "
                "Si ya está abierto, reinicia el Companion con --league-dir seguido de la carpeta "
                "donde está LeagueClient.exe."
            ),
        )

    def _request(self, method: str, path: str, body: dict | None = None) -> Any:
        credentials = self._credentials()
        try:
            with self._lock, warnings.catch_warnings():
                warnings.simplefilter("ignore", InsecureRequestWarning)
                response = self.session.request(
                    method,
                    f"https://127.0.0.1:{credentials.port}{path}",
                    auth=("riot", credentials.password),
                    json=body,
                    verify=False,
                    timeout=(2, 8),
                    allow_redirects=False,
                )
        except requests.Timeout as exc:
            raise CompanionError(
                "client_timeout", "El cliente de League no responde a tiempo."
            ) from exc
        except requests.RequestException as exc:
            raise CompanionError(
                "client_unreachable", "No se pudo conectar con el cliente local de League."
            ) from exc
        status = response.status_code
        if status in {401, 403}:
            raise CompanionError(
                "client_access_denied", "El cliente rechazó el acceso. Vuelve a abrir League."
            )
        if status == 404:
            raise CompanionError(
                "replay_unavailable", "El cliente no tiene esta repetición disponible.", 404
            )
        if status == 429:
            retry_after = 3600
            try:
                reported = int(response.headers.get("Retry-After", "3600"))
                if 1 <= reported <= 86400:
                    retry_after = reported
            except (TypeError, ValueError):
                pass
            if path.startswith("/lol-replays/"):
                with self._lock:
                    self._download_retry_until = time.monotonic() + retry_after
            raise CompanionError(
                "replay_rate_limited",
                "Riot ha limitado las descargas. Espera antes de reintentar.",
                429,
                retry_after=retry_after,
            )
        if status == 409:
            raise CompanionError(
                "client_busy", "El cliente no puede realizar esta acción en su estado actual.", 409
            )
        if not 200 <= status < 300:
            raise CompanionError(
                "client_request_failed",
                "El cliente rechazó la solicitud. Comprueba la repetición en su historial.",
                502,
            )
        if not response.content:
            return {}
        try:
            return response.json()
        except (ValueError, TypeError) as exc:
            raise CompanionError(
                "invalid_client_response", "El cliente devolvió una respuesta no reconocida.", 502
            ) from exc

    def status(self) -> dict[str, Any]:
        try:
            version = self._request("GET", "/riotclient/region-locale")
            if not isinstance(version, dict):
                raise CompanionError(
                    "invalid_client_response", "La región del cliente no está disponible.", 502
                )
            region = version.get("region")
            return {
                "connected": True,
                "client_region": region if isinstance(region, str) and len(region) < 20 else None,
                "replay_api": "unsupported_lcu",
                "replay_playback": "league_client",
                "download_limit_per_hour": 10,
            }
        except CompanionError as exc:
            return {"connected": False, **exc.as_dict()}

    def _validate_region(self, match: GameReference) -> None:
        if match.platform is None:
            return
        data = self._request("GET", "/riotclient/region-locale")
        region = data.get("region") if isinstance(data, dict) else None
        if not isinstance(region, str):
            raise CompanionError(
                "client_region_unknown", "No se pudo verificar la región del cliente.", 409
            )
        if region.upper() not in {match.platform, PLATFORM_REGIONS[match.platform]}:
            raise CompanionError(
                "region_mismatch",
                "La región de la partida no coincide con la cuenta abierta en el cliente.",
                409,
            )

    def metadata(self, match: GameReference) -> ReplayMetadata:
        return self.availability(match)

    def availability(
        self, match: GameReference, context: ReplayContext | None = None
    ) -> ReplayMetadata:
        self._validate_region(match)
        path = f"/lol-replays/v1/metadata/{match.game_id}"
        try:
            data = self._request("GET", path)
        except CompanionError as exc:
            if exc.code != "replay_unavailable":
                raise
            if context is None:
                data = {"state": "unavailable"}
            else:
                # Prepare missing local metadata, as League's history does.
                # Never overwrite a known expired/incompatible replay.
                self._request(
                    "POST",
                    f"/lol-replays/v2/metadata/{match.game_id}/create",
                    context.as_lcu_payload(),
                )
                data = self._request("GET", path)
        if not isinstance(data, dict):
            raise CompanionError(
                "invalid_client_response", "Los metadatos de la repetición no son válidos.", 502
            )
        # Only a whitelist is exposed. LCU responses can include local file paths
        # and arbitrary error text; neither is forwarded to the browser.
        state = data.get("state", "unknown")
        state = (
            state
            if isinstance(state, str) and re.fullmatch(r"[a-zA-Z_-]{1,40}", state)
            else "unknown"
        )
        progress = data.get("downloadProgress")
        progress = (
            float(progress)
            if isinstance(progress, (float, int))
            and not isinstance(progress, bool)
            and math.isfinite(progress)
            and 0 <= progress <= 100
            else None
        )
        # The native LCU field is percentage, retained unchanged and explicit.
        version = data.get("gameVersion")
        version = (
            version if isinstance(version, str) and re.fullmatch(r"[\d.]{1,32}", version) else None
        )
        raw_error = data.get("lastError", data.get("error"))
        error_code = (
            raw_error
            if isinstance(raw_error, str) and re.fullmatch(r"[A-Za-z0-9_-]{1,64}", raw_error)
            else None
        )
        ready = state.lower() in {"watch", "ready", "downloaded"}
        configuration = self._request("GET", "/lol-replays/v1/configuration")
        if not isinstance(configuration, dict):
            raise CompanionError(
                "invalid_client_response", "No se puede verificar la configuración de repeticiones."
            )
        policy = availability(state, error_code, configuration)
        retry_after = 0
        if policy["can_download"]:
            with self._lock:
                now = time.monotonic()
                retry_after = max(0, math.ceil(self._download_retry_until - now))
                recent = [when for when in self._download_times if now - when < 3600]
                if len(recent) >= 10:
                    retry_after = max(retry_after, 1, math.ceil(3600 - (now - min(recent))))
            if retry_after:
                policy.update(
                    availability="rate_limited",
                    availability_label="Límite de descargas alcanzado",
                    message="Se ha alcanzado el límite de descargas. Espera antes de reintentar.",
                    can_download=False,
                )
        return {
            **policy,
            "match_id": match.match_id,
            "game_id": match.game_id,
            "state": state,
            "download_progress": progress,
            "download_percent": progress,
            "game_version": version,
            "error_code": error_code,
            "downloaded": ready,
            "retry_after_seconds": retry_after,
        }

    def _reserve_action(self, action: str, game_id: str) -> None:
        now = time.monotonic()
        with self._lock:
            self._last_actions = {
                key: when for key, when in self._last_actions.items() if now - when < 5
            }
            key = (action, game_id)
            if key in self._last_actions:
                raise CompanionError(
                    "action_pending",
                    "La acción ya se ha solicitado. Espera unos segundos.",
                    429,
                    retry_after=5,
                )
            if action == "download":
                self._download_times = [t for t in self._download_times if now - t < 3600]
                if len(self._download_times) >= 10:
                    wait = math.ceil(3600 - (now - self._download_times[0]))
                    raise CompanionError(
                        "local_download_limit",
                        "Se han solicitado 10 descargas en una hora.",
                        429,
                        retry_after=wait,
                    )
                self._download_times.append(now)
            self._last_actions[key] = now

    def download(
        self, match: GameReference, context: ReplayContext | None = None
    ) -> dict[str, Any]:
        status = self.availability(match, context)
        if not status["can_download"]:
            raise CompanionError(
                f"replay_{status['availability']}",
                status["message"],
                429 if status["retry_after_seconds"] else 409,
                retry_after=status["retry_after_seconds"] or None,
            )
        self._reserve_action("download", match.game_id)
        self._request(
            "POST",
            f"/lol-replays/v1/rofls/{match.game_id}/download",
            {"componentType": "riot-coach-match-review"},
        )
        return {
            "accepted": True,
            "action": "download",
            "match_id": match.match_id,
            "message": "Descarga solicitada al cliente. Consulta el estado de la repetición.",
        }

    def watch(self, match: GameReference) -> dict[str, Any]:
        status = self.availability(match)
        if not status["can_watch"]:
            raise CompanionError(f"replay_{status['availability']}", status["message"], 409)
        self._reserve_action("watch", match.game_id)
        self._request(
            "POST",
            f"/lol-replays/v1/rofls/{match.game_id}/watch",
            {"componentType": "riot-coach-match-review"},
        )
        return {
            "accepted": True,
            "action": "watch",
            "match_id": match.match_id,
            "message": "Apertura solicitada. La repetición se reproduce en League of Legends.",
        }
