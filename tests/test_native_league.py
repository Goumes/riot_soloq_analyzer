from __future__ import annotations

import http.client
import json
import socket
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import Mock

from coach_bridge.config import Config
from coach_bridge.server import create_server
from league_client.config import LeagueConfig
from league_client.errors import LeagueClientError
from league_client.service import LeagueService, installation_directory


class NativeLeagueTests(unittest.TestCase):
    def test_local_directories_are_validated_without_accepting_remote_destinations(self):
        self.assertEqual(installation_directory("E:\\Games\\League"), "E:\\Games\\League")
        self.assertIsNone(installation_directory(None))
        for invalid in (
            "https://example.com",
            "relative/path",
            "//share/League",
            "\\\\share\\League",
            3,
        ):
            with self.subTest(invalid=invalid), self.assertRaises(LeagueClientError):
                installation_directory(invalid)

    def test_changing_installation_keeps_one_client_and_its_download_limits(self):
        client = Mock(config=LeagueConfig())
        client.status.return_value = {"connected": True}
        client._download_times = [123]
        service = LeagueService(client, "win32")
        self.assertTrue(
            service.dispatch("status", {"league_dir": "E:\\Games\\League"})["connected"]
        )
        service.dispatch("status", {"league_dir": None})
        self.assertIs(service.client, client)
        self.assertIsNone(client.config.league_dir)
        self.assertEqual(client._download_times, [123])

    def test_container_host_reports_its_real_limit_without_contacting_a_windows_client(self):
        client = Mock(config=LeagueConfig())
        service = LeagueService(client, "linux")
        status = service.dispatch("status", {})
        self.assertFalse(status["connected"])
        self.assertFalse(status["host_supported"])
        with self.assertRaises(LeagueClientError):
            service.dispatch("download", {}, "EUW1_1234")
        client.download.assert_not_called()

    def test_requests_cannot_inject_hosts_commands_or_invalid_context(self):
        service = LeagueService(Mock(config=LeagueConfig()), "win32")
        for value in (
            {"host": "external.example"},
            {"context": None},
            {"context": {"command": "exec"}},
        ):
            with self.subTest(value=value), self.assertRaises(LeagueClientError):
                service.dispatch("availability", value, "EUW1_1234")


class NativeLeagueHTTPTests(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        with socket.socket() as reservation:
            reservation.bind(("127.0.0.1", 0))
            port = reservation.getsockname()[1]
        self.token = "native-test-secret-" * 3
        self.coach = Mock()
        self.league = Mock()
        self.league.dispatch.return_value = {"connected": True, "host_supported": True}
        self.server = create_server(
            Config(self.token, port=port, runtime=Path(self.folder.name)), self.coach, self.league
        )
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.addCleanup(self.close)

    def close(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=3)

    def request(self, path, value=None, *, authorized=True, origin=None):
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=3)
        headers = {"Content-Type": "application/json"}
        if authorized:
            headers["Authorization"] = "Bearer " + self.token
        if origin:
            headers["Origin"] = origin
        try:
            connection.request("POST", path, json.dumps(value or {}), headers)
            response = connection.getresponse()
            return response.status, json.loads(response.read())
        finally:
            connection.close()

    def test_private_native_routes_need_internal_auth_but_never_a_chatgpt_session(self):
        self.assertEqual(self.request("/league/status", authorized=False)[0], 401)
        self.assertEqual(self.request("/league/status", origin="https://evil.example")[0], 403)
        status, data = self.request("/league/status")
        self.assertEqual(status, 200)
        self.assertTrue(data["connected"])
        self.assertNotIn(self.token, json.dumps(data))
        self.coach.status.assert_not_called()
        self.league.dispatch.assert_called_once_with("status", {})

    def test_expired_replay_and_limits_use_the_existing_runtime_http_boundary(self):
        self.league.dispatch.return_value = {"availability": "expired", "can_download": False}
        self.assertEqual(self.request("/league/replays/EUW1_1234/availability")[0], 200)
        self.league.dispatch.side_effect = LeagueClientError(
            "replay_rate_limited", "Espera.", 429, retry_after=120
        )
        status, data = self.request("/league/replays/EUW1_1234/download")
        self.assertEqual(status, 429)
        self.assertEqual(data["retry_after_seconds"], 120)
