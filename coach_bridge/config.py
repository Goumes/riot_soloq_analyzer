"""Validated configuration and subprocess isolation for managed or shared authentication."""

from __future__ import annotations

import json
import os
import tomllib
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlsplit

MODEL_PROVIDER = "openai"
MAX_BODY = 2_000_000
MAX_OUTPUT = 500_000
TURN_SECONDS = 900


def origin(url: str) -> tuple[str, str, int]:
    parsed = urlsplit(url)
    if (
        parsed.scheme not in ("http", "https")
        or not parsed.hostname
        or parsed.username
        or parsed.password
    ):
        raise ValueError("URL de aplicación inválida")
    if parsed.fragment or parsed.query:
        raise ValueError("La URL no admite query ni fragmentos")
    if parsed.scheme == "http" and parsed.hostname not in ("127.0.0.1", "localhost", "::1"):
        raise ValueError("HTTP sólo se permite para la aplicación local")
    return (
        parsed.scheme,
        parsed.hostname.lower(),
        parsed.port or (443 if parsed.scheme == "https" else 80),
    )


@dataclass(frozen=True)
class Config:
    token: str = field(repr=False)
    app_url: str = "http://127.0.0.1:5173"
    port: int = 8767
    runtime: Path = Path(".coach_runtime")
    codex: str = "codex"
    managed_auth: bool = False
    desktop: bool = False

    def __post_init__(self) -> None:
        if (
            not isinstance(self.token, str)
            or len(self.token) < 32
            or any(not 33 <= ord(c) <= 126 for c in self.token)
        ):
            raise ValueError(
                "SOLOQ_COACH_BRIDGE_TOKEN debe contener al menos 32 caracteres sin espacios"
            )
        origin(self.app_url)
        if self.desktop and not self.managed_auth:
            raise ValueError("El escritorio usa una sesión de ChatGPT propia")
        if not (0 if self.desktop else 1) <= self.port <= 65535:
            raise ValueError("Puerto inválido")

    def callback_url(self, url: str) -> str:
        if not isinstance(url, str) or origin(url) != origin(self.app_url):
            raise ValueError("Callback fuera del origen permitido")
        if urlsplit(url).path != "/api/coach/tools":
            raise ValueError("Ruta de callback no permitida")
        return url

    def command(self) -> list[str]:
        runtime = self.runtime.resolve()
        for directory in (runtime, runtime / "cwd", runtime / "state", runtime / "logs"):
            directory.mkdir(parents=True, exist_ok=True, mode=0o700)
            directory.chmod(0o700)
        overrides = {
            "sqlite_home": str(runtime / "state"),
            "log_dir": str(runtime / "logs"),
            "model_provider": MODEL_PROVIDER,
            "approval_policy": "never",
            "sandbox_mode": "read-only",
            "web_search": "disabled",
            "history.persistence": "none",
            "shell_environment_policy.inherit": "none",
            "project_doc_max_bytes": 0,
            "features.skip_host_skill_discovery": True,
        }
        if self.managed_auth:
            home = runtime / "auth"
            home.mkdir(exist_ok=True, mode=0o700)
            home.chmod(0o700)
            overrides["cli_auth_credentials_store"] = "file"
        disabled = (
            "shell_tool",
            "unified_exec",
            "shell_snapshot",
            "apps",
            "plugins",
            "hooks",
            "multi_agent",
            "multi_agent_v2",
            "browser_use",
            "computer_use",
            "image_generation",
            "code_mode",
            "js_repl",
            "memories",
            "goals",
            "sleep_tool",
            "skill_search",
            "skill_mcp_dependency_install",
            "remote_plugin",
            "in_app_browser",
            "standalone_web_search",
            "workspace_dependencies",
            "request_permissions_tool",
            "daemon_auto_start",
            "artifact",
            "realtime_conversation",
            "terminal_visualization_instructions",
            "tool_suggest",
            "tool_search",
            "code_mode_only",
            "skill_env_var_dependency_prompt",
        )
        overrides.update({f"features.{feature}": False for feature in disabled})
        # Empty tables do not remove inherited MCP entries.
        # Disable every configured server explicitly.
        config_home = (
            runtime / "auth"
            if self.managed_auth
            else Path(os.environ.get("CODEX_HOME", str(Path.home() / ".codex")))
        )
        try:
            settings = tomllib.loads((config_home / "config.toml").read_text())
        except FileNotFoundError:
            settings = {}
        for name in settings.get("mcp_servers", {}):
            overrides[f"mcp_servers.{json.dumps(name)}.enabled"] = False
        command = [self.codex, "app-server", "--stdio"]
        for key, value in overrides.items():
            command.extend(("-c", f"{key}={json.dumps(value)}"))
        return command

    def process_env(self) -> dict[str, str]:
        # The bridge/callback/Riot secrets must never reach the provider process or its tools.
        allowed = (
            "PATH",
            "HOME",
            "USERPROFILE",
            "CODEX_HOME",
            "XDG_CONFIG_HOME",
            "XDG_DATA_HOME",
            "LANG",
            "LC_ALL",
            "SYSTEMROOT",
            "WINDIR",
            "TMPDIR",
            "TEMP",
            "TMP",
            "APPDATA",
            "LOCALAPPDATA",
            "HTTPS_PROXY",
            "HTTP_PROXY",
            "ALL_PROXY",
            "NO_PROXY",
            "SSL_CERT_FILE",
            "SSL_CERT_DIR",
        )
        env = {key: os.environ[key] for key in allowed if key in os.environ}
        if self.managed_auth:
            env["CODEX_HOME"] = str(self.runtime.resolve() / "auth")
            # Native app children must not inherit unrelated IDE integration.
            env.pop("XDG_CONFIG_HOME", None)
            env.pop("XDG_DATA_HOME", None)
        return env
