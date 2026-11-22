from __future__ import annotations

import http.client
import json
import tempfile
import threading
import unittest
from pathlib import Path

from coach_bridge.config import Config
from coach_bridge.server import BridgeServer, make_handler
from coach_bridge.service import CoachService
from coach_bridge.usage import UsageCache, normalize_usage

TOKEN = "test_coach_usage_private_abcdefghijklmnopqrstuvwxyz"
STAMP = "2026-10-30T12:00:00Z"
RAW = {
    "accountId": "secret-account",
    "email": "private@example.org",
    "ordinaryUsageAllowed": True,
    "rateLimits": {
        "limitId": "codex",
        "primary": {"usedPercent": 75, "windowDurationMins": 300, "resetsAt": 1793379600},
        "secondary": {"usedPercent": 12, "windowDurationMins": 10080},
    },
}


class UsageNormalizationTests(unittest.TestCase):
    def test_percentage_remaining_windows_and_seconds_are_not_inferred(self):
        result = normalize_usage(RAW, STAMP)
        self.assertEqual(result["status"], "available")
        primary = result["buckets"][0]["primary"]
        self.assertEqual(primary["remaining_percent"], 25)
        self.assertEqual(primary["window_minutes"], 300)
        self.assertEqual(primary["resets_at"], "2026-10-30T17:00:00Z")
        self.assertIsNone(result["buckets"][0]["secondary"]["resets_at"])
        self.assertNotIn("secret", json.dumps(result))
        self.assertNotIn("@", json.dumps(result))

    def test_multiple_buckets_are_separate_and_legacy_mirror_is_not_duplicated(self):
        raw = dict(
            RAW,
            rateLimitsByLimitId={
                "codex": RAW["rateLimits"],
                "alias": {
                    "limitName": "private@example.org",
                    "normalModelSlug": "catalog-fast",
                    "primary": {"usedPercent": 100},
                },
            },
        )
        result = normalize_usage(
            raw, STAMP, [{"model": "catalog-fast", "display_name": "Modelo ligero"}]
        )
        self.assertEqual(len(result["buckets"]), 2)
        self.assertEqual(
            [bucket["primary"]["remaining_percent"] for bucket in result["buckets"]], [0, 25]
        )
        self.assertEqual(
            [bucket["name"] for bucket in result["buckets"]], ["Modelo ligero", "Codex"]
        )
        self.assertEqual(result["buckets"][0]["model"], "catalog-fast")
        self.assertNotIn("private", json.dumps(result))

    def test_invalid_percentages_do_not_become_full_or_exhausted_allowances(self):
        for value in (True, -1, 101, 10**1000, float("nan"), float("inf"), "20", None):
            with self.subTest(value=value):
                raw = {"rateLimits": {"primary": {"usedPercent": value}}}
                self.assertIsNone(
                    normalize_usage(raw, STAMP)["buckets"][0]["primary"]["remaining_percent"]
                )
        for used, remaining in ((0, 100), (100, 0), (25.5, 74.5)):
            result = normalize_usage({"rateLimits": {"primary": {"usedPercent": used}}}, STAMP)
            self.assertEqual(result["buckets"][0]["primary"]["remaining_percent"], remaining)

    def test_null_limits_and_unlimited_credits_have_no_fabricated_percentage(self):
        self.assertEqual(normalize_usage({"rateLimits": {}}, STAMP)["buckets"], [])
        result = normalize_usage(
            {
                "rateLimits": {
                    "credits": {
                        "hasCredits": True,
                        "unlimited": True,
                        "balance": "secret-balance",
                    }
                }
            },
            STAMP,
        )
        self.assertIsNone(result["buckets"][0]["primary"])
        self.assertEqual(result["buckets"][0]["credits"], {"has_credits": True, "unlimited": True})
        self.assertNotIn("100", json.dumps(result))
        self.assertNotIn("balance", json.dumps(result))

    def test_permissions_and_spend_controls_are_explicit_even_with_full_windows(self):
        result = normalize_usage(
            {
                "ordinaryUsageAllowed": False,
                "rateLimits": {
                    "primary": {"usedPercent": 0},
                    "spendControlReached": True,
                    "individualLimit": {
                        "remainingPercent": 0,
                        "resetsAt": 1793379600,
                        "limit": "private",
                        "used": "private",
                    },
                },
            },
            STAMP,
        )
        self.assertFalse(result["ordinary_usage_allowed"])
        self.assertTrue(result["buckets"][0]["spend_control_reached"])
        self.assertEqual(result["buckets"][0]["individual_limit"]["remaining_percent"], 0)
        self.assertNotIn("private", json.dumps(result))


class UsageCacheTests(unittest.TestCase):
    def test_cache_ttl_manual_refresh_invalidation_and_failure_freshness(self):
        now, calls = [0], []
        cache = UsageCache(clock=lambda: now[0])

        def load():
            calls.append(True)
            return normalize_usage(RAW, STAMP)

        first = cache.read(load)
        first["buckets"].clear()  # Callers cannot mutate the cached snapshot.
        self.assertEqual(len(cache.read(load)["buckets"]), 1)
        self.assertEqual(len(calls), 1)
        cache.read(load, force=True)
        self.assertEqual(len(calls), 2)
        now[0] = 46
        cache.read(load)
        self.assertEqual(len(calls), 3)
        cache.invalidate()
        stale = cache.read(lambda: (_ for _ in ()).throw(RuntimeError("secret")))
        self.assertTrue(stale["stale"])
        self.assertEqual(stale["fetched_at"], STAMP)
        self.assertNotIn("secret", json.dumps(stale))

    def test_old_account_quota_cannot_return_after_sign_in_changes(self):
        cache = UsageCache()
        cache.read(lambda: normalize_usage(RAW, STAMP))

        def replaced_in_flight():
            cache.clear_account()
            return normalize_usage(RAW, STAMP)

        self.assertEqual(cache.read(replaced_in_flight, force=True)["buckets"], [])
        self.assertEqual(cache.read(lambda: (_ for _ in ()).throw(RuntimeError()))["buckets"], [])


class UsageRpc:
    def __init__(self, command, cwd, env, handler):
        self.connected, self.handler = True, handler
        self.calls = []
        self.account_type = "chatgpt"

    def request(self, method, params, timeout=40):
        self.calls.append((method, params))
        if method == "account/read":
            return {"account": {"type": self.account_type, "email": "private@example.org"}}
        if method == "account/rateLimits/read":
            return RAW
        return {}

    def send(self, value):
        pass

    def close(self):
        self.connected = False


class UsageServiceTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.config = Config(TOKEN, runtime=Path(self.tmp.name))
        self.service = CoachService(self.config, rpc_factory=UsageRpc)

    def tearDown(self):
        self.service.close()
        self.tmp.cleanup()

    def test_service_authentication_cache_notifications_and_force(self):
        self.assertEqual(self.service.usage()["status"], "available")
        rpc = self.service.rpc
        self.service.usage()
        self.assertEqual(sum(method == "account/rateLimits/read" for method, _ in rpc.calls), 1)
        self.service._on_message(
            {"method": "account/rateLimits/updated", "params": {"rateLimits": {}}}
        )
        self.assertEqual(self.service.usage()["buckets"][0]["primary"]["remaining_percent"], 25)
        self.assertEqual(sum(method == "account/rateLimits/read" for method, _ in rpc.calls), 2)
        rpc.account_type = "apiKey"
        self.assertEqual(self.service.usage(force=True)["status"], "auth_required")
        self.assertEqual(sum(method == "account/rateLimits/read" for method, _ in rpc.calls), 2)

    def test_usage_http_requires_private_token_and_strict_refresh_query(self):
        server = BridgeServer(("127.0.0.1", 0), make_handler(self.config, self.service))
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)

        def get(path, token=None):
            connection = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=3)
            connection.request(
                "GET", path, headers={"Authorization": f"Bearer {token}"} if token else {}
            )
            response = connection.getresponse()
            status, data = response.status, json.loads(response.read())
            connection.close()
            return status, data

        self.assertEqual(get("/usage")[0], 401)
        status, data = get("/usage?force=true", TOKEN)
        self.assertEqual(status, 200)
        self.assertEqual(data["status"], "available")
        self.assertEqual(get("/usage?force=invalid", TOKEN)[0], 400)
        self.assertEqual(get("/usage?token=secret", TOKEN)[0], 400)


if __name__ == "__main__":
    unittest.main()
