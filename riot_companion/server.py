"""Loopback-only HTTP boundary with token authentication and exact-origin CORS."""

from __future__ import annotations

import hmac
import json
import re
import socket
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import urlsplit

from . import __version__
from .config import CompanionConfig
from .errors import CompanionError
from .lcu import GameReference, LCUClient, ReplayContext, ReplayGateway

REPLAY_ROUTE = re.compile(r"/replays/([^/]+)(?:/(availability|download|watch))?\Z")
MAX_BODY_BYTES = 4096


class CompanionServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = 16

    def __init__(self, config: CompanionConfig, gateway: ReplayGateway | None = None) -> None:
        self.config = config
        self.gateway = gateway or LCUClient(config)
        super().__init__(("127.0.0.1", config.port), CompanionHandler)

    def get_request(self) -> tuple[socket.socket, Any]:
        connection, address = super().get_request()
        connection.settimeout(10)
        return connection, address


class CompanionHandler(BaseHTTPRequestHandler):
    server: CompanionServer
    server_version = f"RiotCoachCompanion/{__version__}"
    sys_version = ""

    def log_message(self, format: str, *args: Any) -> None:
        # No request/header logging: pairing and LCU secrets are never logged.
        return

    def _respond(
        self, status: int, body: dict | None = None, *, retry_after: int | None = None
    ) -> None:
        data = (
            json.dumps(body, ensure_ascii=False, allow_nan=False).encode()
            if body is not None
            else b""
        )
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Connection", "close")
        self.send_header("Vary", "Origin")
        origin = self.headers.get("Origin")
        if origin in self.server.config.allowed_origins:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Expose-Headers", "Retry-After")
            if self.command == "OPTIONS":
                self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
                self.send_header("Access-Control-Max-Age", "600")
                if self.headers.get("Access-Control-Request-Private-Network") == "true":
                    self.send_header("Access-Control-Allow-Private-Network", "true")
        if retry_after is not None:
            self.send_header("Retry-After", str(retry_after))
        self.end_headers()
        if data:
            self.wfile.write(data)
        self.close_connection = True

    def _security(self, *, authenticate: bool) -> None:
        # A hostile page must not access the service through a rebinding hostname.
        host = self.headers.get_all("Host", [])
        allowed_hosts = {
            f"127.0.0.1:{self.server.server_port}",
            f"localhost:{self.server.server_port}",
        }
        if len(host) != 1 or host[0] not in allowed_hosts:
            raise CompanionError(
                "invalid_host", "El servicio solo admite un Host de loopback.", 403
            )
        origins = self.headers.get_all("Origin", [])
        if len(origins) > 1 or (origins and origins[0] not in self.server.config.allowed_origins):
            raise CompanionError(
                "origin_denied", "El origen de esta aplicación no está autorizado.", 403
            )
        if authenticate:
            headers = self.headers.get_all("Authorization", [])
            expected = f"Bearer {self.server.config.pairing_token}"
            if len(headers) != 1 or not hmac.compare_digest(
                headers[0].encode("utf-8"), expected.encode("utf-8")
            ):
                raise CompanionError(
                    "pairing_required", "Introduce el token del companion local.", 401
                )

    def _read_body(self) -> dict:
        if self.headers.get("Transfer-Encoding"):
            raise CompanionError("invalid_body", "No se admiten cuerpos de longitud variable.", 400)
        if self.headers.get_content_type() != "application/json":
            raise CompanionError(
                "json_required", "Envía un cuerpo JSON con Content-Type application/json.", 415
            )
        lengths = self.headers.get_all("Content-Length", [])
        if len(lengths) != 1 or not lengths[0].isdigit() or len(lengths[0]) > 12:
            raise CompanionError("length_required", "Content-Length es obligatorio.", 411)
        length = int(lengths[0])
        if length > MAX_BODY_BYTES:
            raise CompanionError(
                "body_too_large", "El cuerpo de la petición es demasiado grande.", 413
            )
        try:
            data = json.loads(self.rfile.read(length).decode("utf-8"))
        except (ValueError, UnicodeError) as exc:
            raise CompanionError("invalid_json", "El cuerpo JSON no es válido.", 400) from exc
        if not isinstance(data, dict):
            raise CompanionError("invalid_body", "El cuerpo debe ser un objeto JSON.", 400)
        return data

    def _route(self) -> None:
        parsed = urlsplit(self.path)
        if parsed.scheme or parsed.netloc or parsed.query or parsed.fragment:
            raise CompanionError("invalid_route", "Ruta no válida.", 400)
        path = parsed.path
        self._security(authenticate=self.command != "OPTIONS" and path != "/health")
        if self.command == "OPTIONS":
            origin = self.headers.get("Origin")
            if not origin:
                raise CompanionError("origin_required", "El preflight requiere un origen.", 400)
            if self.headers.get("Access-Control-Request-Method") not in {"GET", "POST"}:
                raise CompanionError("method_denied", "Método no permitido.", 405)
            requested = {
                h.strip().lower()
                for h in self.headers.get("Access-Control-Request-Headers", "").split(",")
                if h.strip()
            }
            if not requested.issubset({"authorization", "content-type"}):
                raise CompanionError("headers_denied", "Cabeceras de preflight no permitidas.", 403)
            self._respond(204)
        elif self.command == "GET" and path == "/health":
            self._respond(
                200,
                {
                    "service": "riot-coach-companion",
                    "version": __version__,
                    "protocol_version": 1,
                    "pairing_required": True,
                    "replay_availability": True,
                },
            )
        elif self.command == "GET" and path == "/status":
            self._respond(200, self.server.gateway.status())
        elif match := REPLAY_ROUTE.fullmatch(path):
            reference = GameReference.parse(match[1])
            action = match[2]
            if self.command == "GET" and action is None:
                self._respond(200, self.server.gateway.metadata(reference))
            elif self.command == "POST" and action in {"availability", "download", "watch"}:
                body = self._read_body()
                if action in {"availability", "download"}:
                    context = ReplayContext.parse(body)
                    if action == "availability":
                        self._respond(200, self.server.gateway.availability(reference, context))
                    else:
                        self._respond(202, self.server.gateway.download(reference, context))
                else:
                    if body:
                        raise CompanionError(
                            "invalid_body", "El cuerpo de esta operación debe ser {}.", 400
                        )
                    self._respond(202, self.server.gateway.watch(reference))
            else:
                raise CompanionError("method_denied", "Método no permitido para esta ruta.", 405)
        else:
            raise CompanionError("not_found", "Ruta no encontrada.", 404)

    def _handle(self) -> None:
        try:
            self._route()
        except CompanionError as exc:
            self._respond(exc.status, exc.as_dict(), retry_after=exc.retry_after)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True
        except Exception:
            # Unexpected errors do not expose exception text, credentials or paths.
            self._respond(
                500,
                {"error": {"code": "internal_error", "message": "Error interno del companion."}},
            )

    do_GET = _handle
    do_POST = _handle
    do_OPTIONS = _handle
    do_PUT = _handle
    do_DELETE = _handle
    do_PATCH = _handle
