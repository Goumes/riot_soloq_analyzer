"""The entire tool surface available to the coaching model."""

from __future__ import annotations

import http.client
import json
import re
from urllib.parse import urlsplit

STRING = {"type": "string", "minLength": 1, "maxLength": 300}


def spec(name: str, description: str, properties: dict, required: tuple[str, ...] = ()) -> dict:
    return {
        "type": "function",
        "name": name,
        "description": description,
        "inputSchema": {
            "type": "object",
            "properties": properties,
            "required": list(required),
            "additionalProperties": False,
        },
    }


TOOL_SPECS = [
    spec(
        "get_coaching_context",
        "Lee el perfil, objetivos activos, hipótesis y revisiones del jugador.",
        {},
    ),
    spec(
        "list_matches",
        "Lista partidas reales recientes del jugador, con sus métricas.",
        {"champion": STRING, "limit": {"type": "integer", "minimum": 1, "maximum": 30}},
    ),
    spec(
        "get_match",
        "Lee el detalle completo de una partida real por su identificador.",
        {"match_id": STRING},
        ("match_id",),
    ),
    spec(
        "compare_recent_matches",
        "Compara bloques disjuntos de partidas elegibles; no atribuye causalidad.",
        {"champion": STRING, "games": {"type": "integer", "minimum": 1, "maximum": 20}},
    ),
    spec(
        "get_match_evidence",
        "Lee evidencias trazables de muertes, ventajas y eventos de una partida.",
        {"match_id": STRING},
        ("match_id",),
    ),
    spec(
        "propose_goal",
        "Guarda una propuesta de ejercicio para que el jugador la revise y acepte. "
        "No activa ni modifica objetivos. Escribe focus, exercise y reason para un jugador, "
        "sin IDs ni nombres de herramientas. Cita momentos con enlaces legibles de citations.",
        {
            "focus": {"type": "string", "minLength": 3, "maxLength": 300},
            "exercise": {"type": "string", "minLength": 3, "maxLength": 2000},
            "champion": STRING,
            "review_after_games": {"type": "integer", "minimum": 1, "maximum": 30},
            "reason": {"type": "string", "maxLength": 3000},
        },
        ("focus", "exercise"),
    ),
]
TOOLS = {tool["name"]: tool for tool in TOOL_SPECS}


def validate_arguments(name: str, arguments: object) -> dict:
    if name not in TOOLS or not isinstance(arguments, dict):
        raise ValueError("Herramienta o argumentos no permitidos")
    schema = TOOLS[name]["inputSchema"]
    if set(arguments) - set(schema["properties"]) or set(schema["required"]) - set(arguments):
        raise ValueError("Campos de herramienta inválidos")
    for key, value in arguments.items():
        rule = schema["properties"][key]
        if rule["type"] == "integer":
            if type(value) is not int or not rule["minimum"] <= value <= rule["maximum"]:
                raise ValueError("Límite de herramienta inválido")
        elif (
            not isinstance(value, str)
            or not rule.get("minLength", 0) <= len(value) <= rule["maxLength"]
        ):
            raise ValueError("Texto de herramienta inválido")
    if "match_id" in arguments and not re.fullmatch(r"[A-Z0-9]+_[0-9]+", arguments["match_id"]):
        raise ValueError("Identificador de partida inválido")
    return arguments


def post_json(url: str, token: str, payload: dict, timeout: int = 30) -> object:
    """No proxies or redirects: the callback destination was validated against Config.app_url."""
    parsed = urlsplit(url)
    cls = http.client.HTTPSConnection if parsed.scheme == "https" else http.client.HTTPConnection
    connection = cls(parsed.hostname, parsed.port, timeout=timeout)
    try:
        raw = json.dumps(payload, ensure_ascii=False)
        connection.request(
            "POST",
            parsed.path,
            raw.encode(),
            {"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        )
        response = connection.getresponse()
        body = response.read(2_000_001)
        if len(body) > 2_000_000 or response.status < 200 or response.status >= 300:
            raise ValueError("La aplicación no pudo resolver la herramienta")
        return json.loads(body)
    finally:
        connection.close()


def call_tool(
    url: str, token: str, app_thread_id: str, name: str, arguments: dict, run_id: str
) -> object:
    result = post_json(
        url,
        token,
        {"thread_id": app_thread_id, "name": name, "arguments": arguments, "run_id": run_id},
    )
    return result.get("result", result) if isinstance(result, dict) else result
