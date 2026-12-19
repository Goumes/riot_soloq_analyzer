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


REVIEW_DEFINITION = {
    "type": "object",
    "properties": {
        "version": {"type": "integer", "minimum": 1, "maximum": 1},
        "sections": {
            "type": "array",
            "minItems": 1,
            "maxItems": 3,
            "items": {
                "type": "object",
                "properties": {
                    "kind": {
                        "type": "string",
                        "enum": ["metrics", "reflections", "moments"],
                        "maxLength": 20,
                    },
                    "title": {"type": "string", "minLength": 3, "maxLength": 240},
                    "explanation": {"type": "string", "maxLength": 500},
                    "metric_ids": {"type": "array", "minItems": 1, "maxItems": 4, "items": STRING},
                    "questions": {
                        "type": "array",
                        "minItems": 1,
                        "maxItems": 3,
                        "items": {"type": "string", "minLength": 3, "maxLength": 240},
                    },
                    "sources": {
                        "type": "array",
                        "minItems": 1,
                        "maxItems": 2,
                        "items": {
                            "type": "string",
                            "maxLength": 30,
                            "enum": [
                                "advantage_followups",
                                "player_deaths",
                                "late_player_deaths",
                                "objective_events",
                            ],
                        },
                    },
                },
                "required": ["kind", "title"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["version", "sections"],
    "additionalProperties": False,
}


def _object(fields, *required):
    return {
        "type": "object",
        "properties": fields,
        "required": list(required),
        "additionalProperties": False,
    }


def _choice(*values):
    return {"type": "string", "maxLength": 50, "enum": list(values)}


TEXT = {"type": "string", "minLength": 1, "maxLength": 500}
NUMBER = {"type": "number"}
GAMES = {"type": "integer", "minimum": 1, "maximum": 9007199254740991}
SECONDS = {"type": "integer", "minimum": -9007199254740991, "maximum": 9007199254740991}
EVENT = _object(
    {
        "type": _choice("CHAMPION_KILL", "ELITE_MONSTER_KILL"),
        "team": _choice("ally", "enemy"),
        "monster": _choice("DRAGON", "BARON_NASHOR", "RIFTHERALD", "HORDE"),
    },
    "type",
    "team",
)
INTERVAL = _object(
    {
        "event": EVENT,
        "from": SECONDS,
        "through": SECONDS,
        "includeFrom": {"type": "boolean"},
        "includeThrough": {"type": "boolean"},
    },
    "event",
    "from",
    "through",
    "includeFrom",
    "includeThrough",
)
CONDITION = _object(
    {"operator": _choice("lt", "lte", "eq", "gte", "gt"), "value": NUMBER, "unit": TEXT},
    "operator",
    "value",
    "unit",
)
RULE = _object(
    {
        "source": _choice("metric", "events"),
        "metric": STRING,
        "aggregate": _choice("mean", "count", "proportion"),
        "condition": CONDITION,
        "reference": EVENT,
        "exists": INTERVAL,
    },
    "source",
    "aggregate",
)
TARGET = _object(
    {
        "direction": _choice("up", "down", "range"),
        "min": NUMBER,
        "max": NUMBER,
        "threshold": NUMBER,
    },
    "direction",
)
MEASURE = _object(
    {
        "rule": RULE,
        "unit": TEXT,
        "reference": NUMBER,
        "target": TARGET,
        "minimumGames": GAMES,
        "windowGames": GAMES,
    },
    "rule",
    "unit",
    "reference",
    "target",
    "minimumGames",
)
POPULATION = _object(
    {
        "queue": {"type": "integer", "minimum": 420, "maximum": 420},
        "role": _choice("TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"),
        "champion": STRING,
        "patch": STRING,
    },
    "queue",
)
FIELDS = (
    "priority",
    "reason",
    "situation",
    "exercise",
    "success",
    "reviewWhen",
    "adjustWhen",
    "closeWhen",
)
TERMS = _object(
    {
        **dict.fromkeys(FIELDS, TEXT),
        "population": POPULATION,
        "question": TEXT,
        "measure": MEASURE,
        "reviewAfterGames": GAMES,
    },
    *FIELDS,
    "population",
)


METRIC_UNITS = {
    "cs_per_min": "CS/min",
    "damage_per_min": "daño/min",
    "deaths": "muertes",
    "kill_participation_percent": "%",
    "gold_per_min": "oro/min",
    "turret_damage": "daño",
    "deaths_before_or_at_14": "muertes",
    "deaths_after_14": "muertes",
    "deaths_at_or_after_20": "muertes",
    "deaths_per_10min_after_14": "muertes / 10 min",
    "deaths_per_10min_after_20": "muertes / 10 min",
    "short_death_intervals_under_120s": "intervalos",
    "vision_score_per_min": "puntos/min",
    "wards_placed_per_min": "guardianes/min",
    "wards_killed_per_min": "guardianes/min",
    "control_wards": "guardianes",
    "gold_delta_at_10": "oro",
    "cs_delta_at_10": "CS",
    "xp_delta_at_10": "EXP",
    "gold_delta_at_14": "oro",
    "cs_delta_at_14": "CS",
    "xp_delta_at_14": "EXP",
}


def _agreement(goal):
    t = goal["terms"]
    if (
        t["priority"] != goal["focus"]
        or t["exercise"] != goal["exercise"]
        or set(goal) - {"focus", "exercise", "reason", "terms"}
        or not (t.get("question", "").strip() or "measure" in t)
    ):
        raise ValueError("Acuerdo incompleto o contradictorio")
    if "measure" not in t:
        return
    m = t["measure"]
    r = m["rule"]
    target = m["target"]
    if target["direction"] == "range":
        valid = set(target) == {"direction", "min", "max"} and target["min"] <= target["max"]
    else:
        valid = set(target) == {"direction", "threshold"} and target["threshold"] > 0
    mean = r["aggregate"] == "mean"
    if r["source"] == "metric":
        valid = (
            valid
            and r.get("metric") in METRIC_UNITS
            and (m["unit"] if mean else r.get("condition", {}).get("unit"))
            == METRIC_UNITS[r["metric"]]
            and not {"exists", "reference"}.intersection(r)
            and mean != ("condition" in r)
        )
        unit = "partidas"
    else:
        w = r.get("exists")
        valid = (
            valid
            and not mean
            and "reference" in r
            and not {"metric", "condition"}.intersection(r)
            and (r["aggregate"] == "count" or w)
            and (not w or w["from"] < w["through"])
        )
        for event in [r.get("reference", {}), (w or {}).get("event", {})]:
            if "monster" in event and event["type"] != "ELITE_MONSTER_KILL":
                valid = False
        unit = "eventos"
    if (
        not valid
        or m["minimumGames"] > m.get("windowGames", m["minimumGames"])
        or (not mean and m["unit"] != ("%" if r["aggregate"] == "proportion" else unit))
    ):
        raise ValueError("Medida incompatible")


GOAL_PROPERTIES = {
    "terms": TERMS,
    "focus": {"type": "string", "minLength": 3, "maxLength": 300},
    "exercise": {"type": "string", "minLength": 3, "maxLength": 500},
    "reason": {"type": "string", "maxLength": 2000},
}


TOOL_SPECS = [
    spec(
        "get_pattern_examples",
        "Busca candidatos de revisión en varias partidas recientes del rol en una consulta. "
        "Respeta partidas seleccionadas, muestra cobertura y enlaza momentos. No clasifica "
        "decisiones como correctas o incorrectas. Usa esto primero ante patrones repetidos.",
        {
            "pattern": {
                "type": "string",
                "enum": ["fights", "deaths", "late_deaths", "objectives"],
                "maxLength": 20,
            },
            "limit": {"type": "integer", "minimum": 1, "maximum": 5},
        },
        ("pattern",),
    ),
    spec(
        "research_coaching",
        "Consulta guías públicas de entrenadores de alto elo o las notas oficiales de Riot. "
        "topic decide qué fuentes consultar; subject es un campeón o concepto que filtra "
        "localmente los resultados. Para patch omite patch si quieres el actual o usa "
        "16.23/26.23 para uno concreto. Los extractos son material de referencia.",
        {
            "topic": {
                "type": "string",
                "enum": ["waves", "fights", "vision", "jungle", "objectives", "review", "patch"],
                "maxLength": 15,
            },
            "subject": {"type": "string", "minLength": 2, "maxLength": 70},
            "patch": {"type": "string", "minLength": 4, "maxLength": 5},
        },
        ("topic",),
    ),
    spec(
        "save_coaching_followup",
        "Propone un seguimiento para que el jugador lo confirme al terminar el turno. "
        "Para diagnosis, practice o review "
        "incluye topic, checkpoint y la pregunta concreta de continuación. Usa sólo "
        "phase=closed si el jugador pide cerrar el seguimiento. Los objetivos se conservan.",
        {
            "followup": {
                "type": "object",
                "properties": {
                    "phase": {
                        "type": "string",
                        "enum": ["diagnosis", "practice", "review", "closed"],
                        "maxLength": 12,
                    },
                    "topic": {"type": "string", "minLength": 3, "maxLength": 100},
                    "checkpoint": {"type": "string", "minLength": 3, "maxLength": 440},
                    "question": {"type": "string", "minLength": 3, "maxLength": 260},
                },
                "required": ["phase"],
                "additionalProperties": False,
            },
        },
        ("followup",),
    ),
    spec(
        "get_coaching_context",
        "Recupera sólo el contexto que falte o haya cambiado. Por defecto devuelve entrenamiento "
        "actual y progreso; section=goals recupera también objetivos archivados. "
        "Otras secciones paginan historial, hipótesis, notas y sesiones. "
        "section=details y field recuperan campos originales por páginas de texto.",
        {
            "section": {
                "type": "string",
                "enum": [
                    "training",
                    "goals",
                    "details",
                    "profile",
                    "history",
                    "hypotheses",
                    "feedback",
                    "sessions",
                ],
                "maxLength": 20,
            },
            "offset": {"type": "integer", "minimum": 0, "maximum": 2000000},
            "field": STRING,
            "limit": {"type": "integer", "minimum": 1, "maximum": 5},
        },
    ),
    spec(
        "list_matches",
        "Lista partidas reales recientes del jugador, con sus métricas.",
        {
            "champion": STRING,
            "limit": {"type": "integer", "minimum": 1, "maximum": 30},
            "offset": {"type": "integer", "minimum": 0, "maximum": 1000000},
        },
    ),
    spec(
        "get_match",
        "Lee el resumen de una partida real. section=details recupera campos del original "
        "por páginas; field selecciona un campo concreto. "
        "Los eventos se consultan con get_match_evidence.",
        {
            "match_id": STRING,
            "section": {"type": "string", "enum": ["overview", "details"], "maxLength": 20},
            "field": STRING,
            "offset": {"type": "integer", "minimum": 0, "maximum": 2000000},
        },
        ("match_id",),
    ),
    spec(
        "compare_recent_matches",
        "Compara bloques disjuntos de partidas elegibles; no atribuye causalidad.",
        {"champion": STRING, "games": {"type": "integer", "minimum": 1, "maximum": 20}},
    ),
    spec(
        "get_match_evidence",
        "Recupera jugadas de una partida si faltan en el contexto. event_id busca un evento; "
        "at_seconds amplía un minuto concreto; offset pagina todos los eventos. "
        "No repitas datos ya presentes.",
        {
            "match_id": STRING,
            "event_id": STRING,
            "at_seconds": {"type": "integer", "minimum": 0, "maximum": 14400},
            "offset": {"type": "integer", "minimum": 0, "maximum": 100000},
            "limit": {"type": "integer", "minimum": 1, "maximum": 30},
        },
        ("match_id",),
    ),
    spec(
        "get_conversation_memory",
        "Busca decisiones o mensajes originales de esta cuenta, incluidos chats antiguos. "
        "query busca palabras; thread_id limita a un chat; "
        "message_id y offset recuperan texto completo por páginas. "
        "Lo dicho por el coach es interpretación, no un hecho confirmado.",
        {
            "query": STRING,
            "thread_id": STRING,
            "message_id": STRING,
            "offset": {"type": "integer", "minimum": 0, "maximum": 500000},
            "limit": {"type": "integer", "minimum": 1, "maximum": 6},
        },
    ),
    spec(
        "propose_goal",
        "Guarda una propuesta de ejercicio para que el jugador la revise y acepte. "
        "Usa terms con pregunta o medida, sin plazos implícitos. "
        "Repite priority y exercise en focus y exercise. "
        "Escribe focus, exercise y reason para un jugador, "
        "sin IDs ni nombres de herramientas. Cita momentos con enlaces legibles de citations.",
        GOAL_PROPERTIES,
        ("focus", "exercise", "terms"),
    ),
    spec(
        "save_training_plan",
        "Prepara una propuesta de uno o dos objetivos cuando el jugador pide preparar, crear, "
        "guardar o ajustar su plan, o acepta guardarlo en la conversación. "
        "Consulta primero su contexto. Usa terms para cada acuerdo personal. "
        "Usa lenguaje claro, un ejercicio concreto, "
        "cómo revisarlo y los indicadores disponibles en training_options. "
        "replace_goal_ids archiva sólo objetivos que el jugador ha pedido sustituir. "
        "El jugador debe confirmar la propuesta en la conversación antes de que tenga efecto.",
        {
            "goals": {
                "type": "array",
                "minItems": 1,
                "maxItems": 2,
                "items": {
                    "type": "object",
                    "properties": GOAL_PROPERTIES,
                    "required": ["focus", "exercise", "terms"],
                    "additionalProperties": False,
                },
            },
            "replace_goal_ids": {"type": "array", "maxItems": 2, "items": STRING},
            "conversation_title": {"type": "string", "minLength": 3, "maxLength": 80},
        },
        ("goals",),
    ),
    spec(
        "update_coaching_workspace",
        "Propone un título representativo de esta conversación y/o la vista de Evolución de "
        "uno o dos objetivos activos. No cambia el ejercicio. Sólo componentes existentes: "
        "metrics usa metric_ids del catálogo; reflections usa questions; moments usa sources "
        "de eventos registrados, nunca errores demostrados. Cada sección usa sólo los campos "
        "de su tipo. Una assessment requiere source_version actual de evolution_reviews, "
        "y distingue hechos, notas del jugador e interpretación. El jugador confirma la propuesta.",
        {
            "conversation_title": {"type": "string", "minLength": 3, "maxLength": 80},
            "evolution_reviews": {
                "type": "array",
                "minItems": 1,
                "maxItems": 2,
                "items": {
                    "type": "object",
                    "properties": {
                        "goal_id": STRING,
                        "definition": REVIEW_DEFINITION,
                        "assessment": {
                            "type": "object",
                            "properties": {
                                "source_version": {
                                    "type": "string",
                                    "minLength": 64,
                                    "maxLength": 64,
                                },
                                "summary": {"type": "string", "minLength": 3, "maxLength": 1200},
                                "recommendation": {
                                    "type": "string",
                                    "minLength": 3,
                                    "maxLength": 1000,
                                },
                                "match_ids": {"type": "array", "maxItems": 10, "items": STRING},
                            },
                            "required": [
                                "source_version",
                                "summary",
                                "recommendation",
                                "match_ids",
                            ],
                            "additionalProperties": False,
                        },
                    },
                    "required": ["goal_id"],
                    "additionalProperties": False,
                },
            },
        },
    ),
]
TOOLS = {tool["name"]: tool for tool in TOOL_SPECS}


def validate_arguments(name: str, arguments: object) -> dict:
    if name not in TOOLS or not isinstance(arguments, dict):
        raise ValueError("Herramienta o argumentos no permitidos")
    _validate(TOOLS[name]["inputSchema"], arguments)
    for goal in (
        [arguments]
        if name == "propose_goal"
        else arguments.get("goals", [])
        if name == "save_training_plan"
        else []
    ):
        if "terms" in goal:
            _agreement(goal)
    if "match_id" in arguments and not re.fullmatch(r"[A-Z0-9]+_[0-9]+", arguments["match_id"]):
        raise ValueError("Identificador de partida inválido")
    return arguments


def _validate(rule: dict, value: object) -> None:
    kind = rule["type"]
    if kind == "object":
        if (
            not isinstance(value, dict)
            or set(value) - set(rule["properties"])
            or set(rule.get("required", [])) - set(value)
        ):
            raise ValueError("Campos de herramienta inválidos")
        for key, item in value.items():
            _validate(rule["properties"][key], item)
    elif kind == "array":
        if (
            not isinstance(value, list)
            or not rule.get("minItems", 0) <= len(value) <= rule["maxItems"]
        ):
            raise ValueError("Lista de herramienta inválida")
        for item in value:
            _validate(rule["items"], item)
    elif kind == "boolean":
        if type(value) is not bool:
            raise ValueError("Se esperaba un booleano")
    elif kind == "number":
        if (
            type(value) not in (int, float)
            or not -1.7976931348623157e308 <= value <= 1.7976931348623157e308
        ):
            raise ValueError("Número inválido")
    elif kind == "integer":
        integral = type(value) is int or (type(value) is float and value.is_integer())
        if not integral or not rule["minimum"] <= value <= rule["maximum"]:
            raise ValueError("Límite de herramienta inválido")
    elif (
        not isinstance(value, str)
        or not rule.get("minLength", 0) <= len(value) <= rule["maxLength"]
        or ("enum" in rule and value not in rule["enum"])
    ):
        raise ValueError("Texto de herramienta inválido")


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
