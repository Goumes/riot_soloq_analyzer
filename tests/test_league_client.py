"""Native League integration tests without a running client or replay downloads."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import requests

from league_client.config import LeagueConfig, lockfile_candidates
from league_client.errors import LeagueClientError
from league_client.lcu import GameReference, LCUClient, ReplayContext, read_credentials


def response(data=None, status=200):
    result = Mock(status_code=status, content=b"{}")
    result.json.return_value = {} if data is None else data
    return result


class ConfigurationTests(unittest.TestCase):
    def test_explicit_lockfile_does_not_silently_fall_back(self):
        path = Path("/custom/lockfile")
        self.assertEqual(lockfile_candidates(LeagueConfig(lockfile=path)), [path])
        self.assertEqual(lockfile_candidates(LeagueConfig(league_dir=path.parent)), [path])

    def test_riot_index_discovers_custom_folder_and_executable_paths(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            league = root / "Juegos/Riot Games/League of Legends"
            league.mkdir(parents=True)
            (league / "LeagueClient.exe").touch()
            riot = root / "Riot Games"
            riot.mkdir()
            (riot / "RiotClientInstalls.json").write_text(
                json.dumps(
                    {
                        "associated_client": {
                            str(league).replace("/", "\\"): "C:/Riot Client/RiotClientServices.exe",
                            str(
                                league / "LeagueClient.exe"
                            ): "C:/Riot Client/RiotClientServices.exe",
                            str(root / "VALORANT/live"): "C:/Riot Client/RiotClientServices.exe",
                            str(root / "RiotClientServices.exe"): "unused",
                            "relative/LeagueClient.exe": "unused",
                            "//server/share/LeagueClient.exe": "unused",
                            "/invalid\x00/LeagueClient.exe": "unused",
                        }
                    }
                ),
                encoding="utf-8-sig",
            )
            with patch.dict("os.environ", {"PROGRAMDATA": str(root)}):
                candidates = lockfile_candidates(LeagueConfig())
                self.assertEqual(candidates[0], league / "lockfile")
                self.assertEqual(candidates.count(league / "lockfile"), 1)
                self.assertNotIn(root / "VALORANT/live/lockfile", candidates)
                self.assertNotIn(root / "lockfile", candidates)
                explicit = root / "Other/lockfile"
                self.assertEqual(lockfile_candidates(LeagueConfig(lockfile=explicit)), [explicit])

    def test_invalid_riot_index_keeps_conventional_discovery_available(self):
        with tempfile.TemporaryDirectory() as folder:
            riot = Path(folder) / "Riot Games"
            riot.mkdir()
            index = riot / "RiotClientInstalls.json"
            with patch.dict("os.environ", {"PROGRAMDATA": folder}):
                baseline = lockfile_candidates(LeagueConfig())
                for raw in (
                    "not json",
                    "[1,2]",
                    '{"associated_client": []}',
                    json.dumps({"associated_client": {str(i): "unused" for i in range(129)}}),
                    " " * 65537,
                    "[" * 2000,
                ):
                    with self.subTest(raw=raw[:60]):
                        index.write_text(raw, encoding="utf-8")
                        self.assertEqual(lockfile_candidates(LeagueConfig()), baseline)

    def test_match_reference_validates_game_id_and_platform(self):
        reference = GameReference.parse("EUW1_1234567890")
        self.assertEqual(reference.game_id, "1234567890")
        self.assertEqual(reference.platform, "EUW1")
        self.assertIsNone(GameReference.parse("1234567890").platform)
        for invalid in (
            "0",
            "-1",
            "01",
            "EUW1_0",
            "EUW1_123/../../settings",
            "euw1_123",
            "INVALID_123",
            "EUW1_123?x=1",
            "EUW1_18446744073709551616",
            "123\n",
        ):
            with self.subTest(invalid=invalid), self.assertRaises(LeagueClientError):
                GameReference.parse(invalid)

    def test_optional_replay_context_is_typed_and_cannot_inject_lcu_paths(self):
        self.assertIsNone(ReplayContext.parse({}))
        context = ReplayContext.parse({"game_version": "16.21.1.1234", "queue_id": 420})
        self.assertEqual(
            context.as_lcu_payload(),
            {
                "gameVersion": "16.21.1.1234",
                "queueId": 420,
                "gameType": "MATCHED_GAME",
            },
        )
        for body in (
            {"game_version": "../../secret", "queue_id": 420},
            {"game_version": "16.21", "queue_id": True},
            {"game_version": "16.21", "queue_id": "420"},
            {"game_version": "16.21", "queue_id": 420, "game_end": False},
            {"game_version": "16.21", "queue_id": 420, "url": "http://example.com"},
        ):
            with self.subTest(body=body), self.assertRaises(LeagueClientError):
                ReplayContext.parse(body)


class LCUClientTests(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.path = Path(self.folder.name) / "lockfile"
        self.path.write_text("LeagueClient:1234:55555:local-password:https", encoding="utf-8")
        self.session = Mock()
        self.session.request.side_effect = self.local_response
        self.client = LCUClient(LeagueConfig(lockfile=self.path), self.session)

    def local_response(self, method, url, **kwargs):
        if url.endswith("/lol-replays/v1/configuration"):
            return response({"isReplaysEnabled": True, "isReplaysForMatchHistoryEnabled": True})
        return self.session.request.return_value

    def test_credentials_scoped_to_loopback_and_never_exposed(self):
        self.session.request.return_value = response({"region": "EUW"})
        status = self.client.status()
        self.assertTrue(status["connected"])
        self.assertNotIn("password", json.dumps(status))
        self.assertNotIn("local-password", repr(read_credentials(self.path)))
        args, kwargs = self.session.request.call_args
        self.assertEqual(args, ("GET", "https://127.0.0.1:55555/riotclient/region-locale"))
        self.assertEqual(kwargs["auth"], ("riot", "local-password"))
        self.assertFalse(kwargs["verify"])
        self.assertFalse(kwargs["allow_redirects"])
        self.assertFalse(self.session.trust_env)
        self.assertEqual(kwargs["timeout"], (2, 8))

    def test_restart_rereads_credentials(self):
        self.session.request.return_value = response({"region": "EUW"})
        self.client.status()
        self.path.write_text("LeagueClient:4321:55556:new-password:https", encoding="utf-8")
        self.client.status()
        self.assertIn(":55556/", self.session.request.call_args.args[1])
        self.assertEqual(self.session.request.call_args.kwargs["auth"][1], "new-password")

    def test_lockfile_validation_and_no_client(self):
        for invalid in (
            "LeagueClient:123:0:secret:https",
            "Other:123:5000:secret:https",
            "LeagueClient:123:5000:secret:http",
            "LeagueClient:123:5000::https",
            "bad",
        ):
            self.path.write_text(invalid, encoding="utf-8")
            with self.subTest(invalid=invalid), self.assertRaises(LeagueClientError):
                read_credentials(self.path)
        self.path.unlink()
        status = self.client.status()
        self.assertEqual(status["error"]["code"], "client_not_running")
        self.assertIn("carpeta configurada", status["error"]["message"])

    def test_auto_discovery_skips_a_stale_invalid_lockfile(self):
        stale = self.path.parent / "old-lockfile"
        stale.write_text("incomplete client startup", encoding="utf-8")
        self.session.request.return_value = response({"region": "EUW"})
        client = LCUClient(LeagueConfig(), self.session)
        with (
            patch("league_client.lcu.lockfile_candidates", return_value=[stale, self.path]),
        ):
            self.assertTrue(client.status()["connected"])
            self.assertEqual(self.session.request.call_args.kwargs["auth"][1], "local-password")

    def test_auto_discovery_error_explains_custom_installation(self):
        client = LCUClient(LeagueConfig(), self.session)
        with (
            patch("league_client.lcu.lockfile_candidates", return_value=[]),
        ):
            status = client.status()
        self.assertFalse(status["connected"])
        self.assertEqual(status["error"]["code"], "client_not_running")
        self.assertIn("Datos y conexiones", status["error"]["message"])
        self.assertIn("League", status["error"]["message"])
        self.session.request.assert_not_called()

    def test_client_failures_are_safe_and_actionable(self):
        for status, code in (
            (401, "client_access_denied"),
            (403, "client_access_denied"),
            (409, "client_busy"),
            (429, "replay_rate_limited"),
            (500, "client_request_failed"),
            (302, "client_request_failed"),
        ):
            self.session.request.return_value = response({"secret": "private"}, status)
            with self.subTest(status=status), self.assertRaises(LeagueClientError) as raised:
                self.client.metadata(GameReference.parse("1234"))
            self.assertEqual(raised.exception.code, code)
            self.assertNotIn("private", json.dumps(raised.exception.as_dict()))
        for exc, code in (
            (requests.Timeout("sensitive password"), "client_timeout"),
            (requests.ConnectionError("sensitive password"), "client_unreachable"),
        ):
            self.session.request.side_effect = exc
            self.assertEqual(self.client.status()["error"]["code"], code)
            self.assertNotIn("sensitive", json.dumps(self.client.status()))

    def test_invalid_json_and_unexpected_metadata_are_rejected(self):
        invalid = response()
        invalid.json.side_effect = ValueError("includes secret")
        self.session.request.return_value = invalid
        with self.assertRaises(LeagueClientError) as raised:
            self.client.metadata(GameReference.parse("1234"))
        self.assertEqual(raised.exception.code, "invalid_client_response")
        for data in ([1], None, "bad"):
            self.session.request.return_value = response(data if data is not None else [])
            with self.assertRaises(LeagueClientError):
                self.client.metadata(GameReference.parse("1234"))

    def test_metadata_whitelists_fields_and_handles_invalid_numbers(self):
        data = {
            "state": "watch",
            "gameId": 1234,
            "downloadProgress": 100,
            "gameVersion": "16.21.1.1234",
            "lastError": "NO_ERROR",
            "roflFileLocation": "C:/Users/private-user/Documents/replay.rofl",
            "password": "must-not-leak",
        }
        self.session.request.return_value = response(data)
        result = self.client.metadata(GameReference.parse("1234"))
        self.assertTrue(result["can_watch"])
        self.assertEqual(result["download_percent"], 100)
        self.assertNotIn("private-user", json.dumps(result))
        self.assertNotIn("must-not-leak", json.dumps(result))
        for invalid in (float("nan"), float("inf"), -1, 101, True, "50"):
            data["downloadProgress"] = invalid
            self.session.request.return_value = response(data)
            self.assertIsNone(self.client.metadata(GameReference.parse("1234"))["download_percent"])

    def test_prefixed_match_is_checked_against_client_region(self):
        self.session.request.return_value = response({"region": "NA"})
        with self.assertRaises(LeagueClientError) as raised:
            self.client.download(GameReference.parse("EUW1_1234"))
        self.assertEqual(raised.exception.code, "region_mismatch")
        self.assertEqual(self.session.request.call_count, 1)

    def test_download_and_watch_use_only_numeric_id_and_known_context(self):
        self.session.request.side_effect = [
            response({"region": "EUW"}),
            response({"state": "download"}),
            response({"isReplaysEnabled": True}),
            response(),
        ]
        result = self.client.download(GameReference.parse("EUW1_1234"))
        self.assertTrue(result["accepted"])
        args, kwargs = self.session.request.call_args
        self.assertEqual(args[0], "POST")
        self.assertTrue(args[1].endswith("/lol-replays/v1/rofls/1234/download"))
        self.assertEqual(kwargs["json"], {"componentType": "riot-coach-match-review"})
        self.session.request.side_effect = self.local_response
        self.session.request.return_value = response({"state": "watch"})
        self.client.watch(GameReference.parse("1234"))
        self.assertTrue(self.session.request.call_args.args[1].endswith("/1234/watch"))

    def test_repeated_actions_and_bulk_downloads_are_limited(self):
        self.session.request.return_value = response({"state": "download"})
        self.client.download(GameReference.parse("1234"))
        with self.assertRaises(LeagueClientError) as raised:
            self.client.download(GameReference.parse("1234"))
        self.assertEqual(raised.exception.code, "action_pending")
        for game_id in range(1235, 1244):
            self.client.download(GameReference.parse(str(game_id)))
        with self.assertRaises(LeagueClientError) as raised:
            self.client.download(GameReference.parse("1244"))
        self.assertEqual(raised.exception.code, "replay_rate_limited")
        self.assertGreater(raised.exception.retry_after, 0)

    def test_optional_match_context_creates_local_metadata_before_download(self):
        self.session.request.side_effect = [
            response({}, 404),
            response(),
            response({"state": "download"}),
            response({"isReplaysEnabled": True}),
            response(),
        ]
        context = ReplayContext("16.21.1.1234", 420, 1793200000000)
        self.client.download(GameReference.parse("1234"), context)
        calls = self.session.request.call_args_list
        self.assertEqual(len(calls), 5)
        self.assertTrue(calls[1].args[1].endswith("/lol-replays/v2/metadata/1234/create"))
        self.assertEqual(calls[1].kwargs["json"]["gameEnd"], 1793200000000)
        self.assertTrue(calls[-1].args[1].endswith("/1234/download"))

    def test_terminal_or_unknown_replay_never_downloads_or_overwrites_metadata(self):
        context = ReplayContext("16.20.1.1234", 420)
        for state in (
            "missingOrExpired",
            "incompatible",
            "unsupported",
            "lost",
            "error",
            "newState",
        ):
            self.session.request.return_value = response({"state": state})
            self.session.request.reset_mock()
            with self.subTest(state=state), self.assertRaises(LeagueClientError):
                self.client.download(GameReference.parse("1234"), context)
            self.assertTrue(
                all(call.args[0] == "GET" for call in self.session.request.call_args_list)
            )
        self.assertEqual(self.client._download_times, [])

    def test_availability_is_rechecked_when_download_or_watch_is_requested(self):
        match = GameReference.parse("1234")
        self.session.request.return_value = response({"state": "download"})
        self.assertTrue(self.client.availability(match)["can_download"])
        self.session.request.return_value = response({"state": "missingOrExpired"})
        for action in (self.client.download, self.client.watch):
            with self.assertRaises(LeagueClientError) as raised:
                action(match)
            self.assertEqual(raised.exception.code, "replay_expired")
        self.assertFalse(
            any(call.args[0] == "POST" for call in self.session.request.call_args_list)
        )

    def test_riot_retry_after_remains_blocked_after_rechecking_availability(self):
        limited = response({}, 429)
        limited.headers = {"Retry-After": "120"}
        self.session.request.side_effect = [
            response({"state": "download"}),
            response({"isReplaysEnabled": True}),
            limited,
        ]
        with self.assertRaises(LeagueClientError):
            self.client.download(GameReference.parse("1234"))
        self.session.request.side_effect = self.local_response
        self.session.request.return_value = response({"state": "download"})
        status = self.client.availability(GameReference.parse("1234"))
        self.assertFalse(status["can_download"])
        self.assertEqual(status["availability"], "rate_limited")
        self.assertGreaterEqual(status["retry_after_seconds"], 119)
