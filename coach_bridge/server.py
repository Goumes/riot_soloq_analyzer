"""Loopback-only authenticated HTTP interface. The web server is its only client."""

from __future__ import annotations

import hmac
import json
import queue
import re
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

from league_client.errors import LeagueClientError
from league_client.service import LeagueService

from .config import MAX_BODY, Config, origin
from .protocol import RpcError
from .service import BridgeError, CoachService


def make_handler(config: Config, service: CoachService, league: LeagueService | None = None):
    league = league or LeagueService()

    class Handler(BaseHTTPRequestHandler):
        server_version = "SoloQCoach/1"
        protocol_version = "HTTP/1.0"

        def setup(self):
            super().setup()
            self.connection.settimeout(90)

        def log_message(self, *_):
            pass  # Paths, login codes and bearer tokens must never enter access logs.

        def _write(self, status: int, body: dict):
            raw = json.dumps(body, ensure_ascii=False).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(raw)

        def _validate(self, public: bool = False):
            expected = {
                f"127.0.0.1:{self.server.server_port}",
                f"localhost:{self.server.server_port}",
                f"[::1]:{self.server.server_port}",
            }
            if (
                len(self.headers.get_all("Host", [])) != 1
                or self.headers.get("Host", "").lower() not in expected
            ):
                raise BridgeError("Host no permitido", "forbidden", 403)
            if (
                self.path.startswith("http")
                or (urlsplit(self.path).query and self.path != "/usage?force=true")
                or urlsplit(self.path).fragment
            ):
                raise BridgeError("Ruta inválida", "bad_request")
            requested_origin = self.headers.get("Origin")
            if requested_origin:
                try:
                    if origin(requested_origin) != origin(config.app_url):
                        raise ValueError()
                except ValueError as exc:
                    raise BridgeError("Origen no permitido", "forbidden", 403) from exc
            if public:
                return
            auth = self.headers.get_all("Authorization", [])
            if len(auth) != 1 or not hmac.compare_digest(
                auth[0].encode(), f"Bearer {config.token}".encode()
            ):
                raise BridgeError("No autorizado", "unauthorized", 401)

        def _body(self) -> dict:
            if (
                self.headers.get("Transfer-Encoding")
                or len(self.headers.get_all("Content-Length", [])) != 1
            ):
                raise BridgeError("Se requiere Content-Length", "bad_request", 411)
            try:
                length = int(self.headers["Content-Length"])
            except ValueError as exc:
                raise BridgeError("Longitud inválida") from exc
            if not 0 < length <= MAX_BODY:
                raise BridgeError("Solicitud demasiado grande", "body_too_large", 413)
            if self.headers.get_content_type() != "application/json":
                raise BridgeError("Se requiere JSON", "unsupported_media_type", 415)
            try:
                raw = self.rfile.read(length)
                if len(raw) != length:
                    raise ValueError()
                value = json.loads(
                    raw, parse_constant=lambda _: (_ for _ in ()).throw(ValueError())
                )
                if not isinstance(value, dict):
                    raise ValueError()
                return value
            except (ValueError, UnicodeError, RecursionError) as exc:
                raise BridgeError("JSON inválido") from exc

        def do_OPTIONS(self):
            self._safe(
                lambda: (_ for _ in ()).throw(
                    BridgeError(
                        "El puente sólo admite conexiones desde el servidor de SoloQ Lab",
                        "forbidden",
                        403,
                    )
                )
            )

        def do_GET(self):
            self._safe(self._get)

        def _get(self):
            self._validate(public=self.path == "/health")
            if self.path == "/health":
                self._write(200, {"service": "soloq-coach-bridge", "protocol": 1})
            elif self.path in ("/status", "/auth/status"):
                self._write(200, service.status())
            elif self.path == "/models":
                self._write(200, {"models": service.models()})
            elif self.path in ("/usage", "/usage?force=true"):
                self._write(200, service.usage(force=self.path.endswith("?force=true")))
            elif re.fullmatch(r"/runs/[A-Za-z0-9_-]{1,128}", self.path):
                self._write(200, service.get_run(self.path.rsplit("/", 1)[1]))
            else:
                raise BridgeError("Ruta no encontrada", "not_found", 404)

        def do_POST(self):
            self._safe(self._post)

        def _post(self):
            self._validate()
            data = self._body()
            if self.path == "/league/status":
                self._write(200, league.dispatch("status", data))
            elif match := re.fullmatch(
                r"/league/replays/([A-Z0-9_]+)/(?P<action>availability|download|watch)", self.path
            ):
                action = match["action"]
                self._write(
                    200 if action == "availability" else 202,
                    league.dispatch(action, data, match[1]),
                )
            elif self.path == "/auth/login":
                if set(data) != {"method"}:
                    raise BridgeError("Solicitud de acceso inválida")
                self._write(200, service.login(data["method"]))
            elif self.path == "/auth/cancel":
                if data:
                    raise BridgeError("La solicitud debe estar vacía")
                self._write(200, service.cancel_login())
            elif self.path == "/recover":
                if data:
                    raise BridgeError("La solicitud debe estar vacía")
                self._write(200, service.recover())
            elif self.path == "/auth/logout":
                if data:
                    raise BridgeError("La solicitud debe estar vacía")
                self._write(200, service.logout())
            elif re.fullmatch(r"/runs/[A-Za-z0-9_-]{1,128}/cancel", self.path):
                if data:
                    raise BridgeError("La solicitud debe estar vacía")
                self._write(200, service.cancel(self.path.split("/")[2]))
            elif self.path == "/turn":
                run = service.start_turn(data)
                self.send_response(200)
                self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.send_header("X-Accel-Buffering", "no")
                self.end_headers()
                try:
                    while True:
                        try:
                            event = run.events.get(timeout=15)
                        except queue.Empty:
                            self.wfile.write(b"\n")
                            self.wfile.flush()
                            continue
                        self.wfile.write((json.dumps(event, ensure_ascii=False) + "\n").encode())
                        self.wfile.flush()
                        if event["type"] in ("done", "error"):
                            return
                except (TimeoutError, BrokenPipeError, ConnectionResetError):
                    # Keep the provider turn alive. The backend can reconcile GET /runs/{id}.
                    return
            else:
                raise BridgeError("Ruta no encontrada", "not_found", 404)

        def _safe(self, operation):
            try:
                operation()
            except BridgeError as exc:
                self._write(exc.status, {"error": {"message": str(exc), "code": exc.code}})
            except LeagueClientError as exc:
                self._write(
                    exc.status,
                    {**exc.as_dict(), "retry_after_seconds": exc.retry_after},
                )
            except (RpcError, OSError):
                try:
                    self._write(
                        503,
                        {
                            "error": {
                                "message": "El servicio Codex no está disponible",
                                "code": "provider_unavailable",
                            }
                        },
                    )
                except OSError:
                    pass
            except Exception:
                self._write(
                    500,
                    {
                        "error": {
                            "message": "Error del servicio de coaching",
                            "code": "bridge_error",
                        }
                    },
                )

    return Handler


class BridgeServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, *args, **kwargs):
        self._connections = threading.BoundedSemaphore(16)
        super().__init__(*args, **kwargs)

    def process_request(self, request, client_address):
        if not self._connections.acquire(blocking=False):
            try:
                request.sendall(b"HTTP/1.0 503 Service Unavailable\r\nContent-Length: 0\r\n\r\n")
            finally:
                self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except Exception:
            self._connections.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self._connections.release()


def create_server(
    config: Config, service: CoachService, league: LeagueService | None = None
) -> BridgeServer:
    return BridgeServer(("127.0.0.1", config.port), make_handler(config, service, league))
