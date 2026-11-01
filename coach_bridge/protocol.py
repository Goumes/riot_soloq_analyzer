"""Concurrent newline-delimited JSON-RPC transport for Codex app-server."""

from __future__ import annotations

import json
import os
import queue
import subprocess
import threading
from collections.abc import Callable


class RpcError(Exception):
    def __init__(self, message: str, code: str = "provider_error"):
        super().__init__(message)
        self.code = code


class CodexRpc:
    def __init__(
        self, command: list[str], cwd: str, env: dict[str, str], handler: Callable | None = None
    ):
        self.handler = handler or (lambda message: None)
        self._write_lock = threading.Lock()
        self._state_lock = threading.Lock()
        self._pending: dict[int, queue.Queue] = {}
        self._counter = 0
        self._disconnected = threading.Event()
        self._stderr = ""
        self.process = subprocess.Popen(
            command,
            cwd=cwd,
            env=env,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            bufsize=1,
            creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
        )
        self.reader = threading.Thread(target=self._read, name="codex-rpc", daemon=True)
        self.reader.start()
        self.error_reader = threading.Thread(
            target=self._read_errors, name="codex-errors", daemon=True
        )
        self.error_reader.start()

    @property
    def connected(self) -> bool:
        return self.process.poll() is None and not self._disconnected.is_set()

    @property
    def failure_code(self) -> str:
        # Only a fixed classification leaves this process; raw stderr can contain private data.
        text = self._stderr.lower()
        if any(word in text for word in ("config.toml", "invalid config", "error parsing")):
            return "provider_config"
        if any(word in text for word in ("permission denied", "access is denied")):
            return "provider_permission"
        return "provider_disconnected"

    def _read_errors(self):
        try:
            for line in self.process.stderr:
                self._stderr = (self._stderr + line)[-4000:]
        except (OSError, ValueError):
            pass

    def send(self, message: dict) -> None:
        with self._write_lock:
            if not self.connected:
                raise RpcError("El proceso Codex no está disponible", "provider_disconnected")
            try:
                self.process.stdin.write(json.dumps(message, ensure_ascii=False) + "\n")
                self.process.stdin.flush()
            except (OSError, ValueError) as exc:
                raise RpcError("Se perdió la conexión con Codex", "provider_disconnected") from exc

    def request(self, method: str, params: dict, timeout: float = 40) -> dict:
        with self._state_lock:
            self._counter += 1
            request_id = self._counter
            result: queue.Queue = queue.Queue(maxsize=1)
            self._pending[request_id] = result
        try:
            self.send({"id": request_id, "method": method, "params": params})
            try:
                response = result.get(timeout=timeout)
            except queue.Empty as exc:
                self.close()
                raise RpcError("Codex tardó demasiado en responder", "provider_timeout") from exc
            if "error" in response:
                # Provider errors may contain paths, prompts or credentials.
                # Do not forward their raw contents.
                error = response["error"]
                code = (
                    self.failure_code if error.get("code") == "disconnected" else "provider_error"
                )
                if any(
                    word in str(error.get("message", "")).lower()
                    for word in ("unauthorized", "not authenticated", "not logged in")
                ):
                    code = "auth_required"
                raise RpcError("No se pudo completar la conexión con ChatGPT", code)
            return response.get("result", {})
        finally:
            with self._state_lock:
                self._pending.pop(request_id, None)

    def _read(self) -> None:
        try:
            while True:
                line = self.process.stdout.readline(4_000_001)
                if not line:
                    break
                if len(line) > 4_000_000:
                    break
                try:
                    message = json.loads(line)
                    if not isinstance(message, dict):
                        continue
                    if "method" in message:
                        self.handler(message)
                    else:
                        with self._state_lock:
                            waiter = self._pending.get(message.get("id"))
                        if waiter:
                            waiter.put_nowait(message)
                except (ValueError, queue.Full):
                    continue
        finally:
            self._disconnected.set()
            with self._state_lock:
                pending = list(self._pending.values())
            for waiter in pending:
                try:
                    waiter.put_nowait({"error": {"code": "disconnected"}})
                except queue.Full:
                    pass
            self.handler({"method": "bridge/disconnected", "params": {}})

    def close(self) -> None:
        if self.process.poll() is None:
            self.process.terminate()
            try:
                self.process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.process.kill()
                self.process.wait(timeout=5)
        if self.reader is not threading.current_thread():
            self.reader.join(timeout=2)
        self.error_reader.join(timeout=2)
        for stream in (self.process.stdin, self.process.stdout, self.process.stderr):
            if stream:
                stream.close()
