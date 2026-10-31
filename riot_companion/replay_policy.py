"""Interpret the client's replay states without guessing availability from age."""

from __future__ import annotations

from typing import Any, TypedDict


class ReplayAvailability(TypedDict):
    availability: str
    availability_label: str
    message: str
    can_download: bool
    can_watch: bool
    should_poll: bool


def availability(state: str, error: str | None, config: dict[str, Any]) -> ReplayAvailability:
    normalized = state.replace("_", "").replace("-", "").lower()
    error_name = (error or "").replace("_", "").replace("-", "").lower()
    code, label, message = (
        "unknown",
        "Disponibilidad sin confirmar",
        "El cliente no ha confirmado que esta repetición esté disponible. Vuelve a comprobarlo.",
    )
    if normalized in {"missingorexpired", "expired"} or "expired" in error_name:
        code, label, message = (
            "expired",
            "Caducada o retirada por Riot",
            "Riot indica que la repetición ha caducado o ya no está disponible. "
            "No se puede descargar. Puedes revisar el análisis o vincular un VOD que conserves.",
        )
    elif normalized == "incompatible":
        code, label, message = (
            "incompatible",
            "Parche incompatible",
            "Esta repetición no es compatible con el parche instalado de League. "
            "No se puede descargar ni abrir con este cliente.",
        )
    elif normalized in {"unsupported", "unavailable", "lost", "error", "failed"}:
        code, label, message = (
            "unavailable",
            "No disponible",
            "El cliente de Riot no permite obtener esta repetición. "
            "Puedes seguir revisando sus estadísticas, notas y vídeos guardados.",
        )
    elif normalized in {"checking", "found", "downloading"}:
        code = "downloading" if normalized == "downloading" else "checking"
        label = "Descargando" if code == "downloading" else "Comprobando disponibilidad"
        message = "Esperando la confirmación del cliente de League."
    elif normalized in {"download", "retrydownload"}:
        code, label, message = (
            "downloadable",
            "Disponible para descargar",
            "El cliente permite solicitar la descarga de esta repetición.",
        )
    elif normalized in {"watch", "ready", "downloaded"}:
        code, label, message = (
            "downloaded",
            "Lista para ver",
            "La repetición está descargada y el cliente permite abrirla.",
        )

    # Terminal replay states take precedence over temporary client conditions.
    if code in {"downloadable", "downloaded", "checking", "downloading"}:
        if not isinstance(config.get("isReplaysEnabled"), bool):
            code, label, message = (
                "unknown",
                "Disponibilidad sin confirmar",
                "El cliente no informa de la configuración necesaria para verificar la repetición.",
            )
        elif (
            config.get("isReplaysEnabled") is False
            or config.get("isReplaysForMatchHistoryEnabled") is False
        ):
            code, label, message = (
                "disabled",
                "Repeticiones no habilitadas",
                "El cliente no tiene habilitadas las repeticiones para el historial. "
                "No se solicitará ninguna descarga.",
            )
        elif config.get("isPatching") is True:
            code, label, message = (
                "client_busy",
                "League se está actualizando",
                "Espera a que termine la actualización de League y comprueba otra vez.",
            )
        elif code == "downloaded" and any(
            config.get(flag) is True
            for flag in ("isPlayingGame", "isPlayingReplay", "isInTournament")
        ):
            code, label, message = (
                "client_busy",
                "Cliente ocupado",
                "Finaliza la partida, repetición o torneo antes de abrir otra repetición.",
            )
    return {
        "availability": code,
        "availability_label": label,
        "message": message,
        "can_download": code == "downloadable",
        "can_watch": code == "downloaded",
        "should_poll": code in {"checking", "downloading"},
    }
