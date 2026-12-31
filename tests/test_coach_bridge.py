from __future__ import annotations

import base64
import http.client
import json
import os
import sys
import tempfile
import threading
import time
import unittest
import zlib
from pathlib import Path
from unittest.mock import patch

from coach_bridge.config import MODEL_PROVIDER, Config
from coach_bridge.protocol import CodexRpc, RpcError
from coach_bridge.server import BridgeServer, make_handler
from coach_bridge.service import BridgeError, CoachService
from coach_bridge.store import RunStore
from coach_bridge.tools import validate_arguments

TOKEN = "test_private_coaching_token_abcdefghijklmnopqrstuvwxyz"
MODEL = "catalog-advanced"
EFFORT = "high"


class FakeRpc:
    def __init__(self, command, cwd, env, handler):
        self.command, self.cwd, self.env, self.handler = command, cwd, env, handler
        self.connected = True
        self.calls, self.sent = [], []

    def request(self, method, params, timeout=40):
        self.calls.append((method, params))
        if method == "account/read":
            return {
                "account": {
                    "type": "chatgpt",
                    "planType": "plus",
                    "email": "private@example.org",
                    "access_token": "private",
                }
            }
        if method == "model/list":
            return {
                "data": [
                    {
                        "id": MODEL,
                        "model": MODEL,
                        "supportedReasoningEfforts": [{"reasoningEffort": EFFORT}],
                        "defaultReasoningEffort": EFFORT,
                        "isDefault": True,
                    }
                ]
            }
        if method == "thread/start":
            return {
                "thread": {"id": "provider_thread"},
                "model": params["model"],
                "modelProvider": MODEL_PROVIDER,
                "reasoningEffort": params.get("config", {}).get("model_reasoning_effort"),
            }
        if method == "turn/start":
            return {"turn": {"id": "provider_turn"}}
        if method == "account/login/start":
            return {
                "type": "chatgptDeviceCode",
                "loginId": "login1",
                "userCode": "code1",
                "verificationUrl": "https://auth.openai.com/codex/device",
            }
        return {}

    def send(self, value):
        self.sent.append(value)

    def close(self):
        self.connected = False


class ServiceTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.config = Config(TOKEN, runtime=Path(self.tmp.name))
        self.callbacks = []

        def callback(*args):
            self.callbacks.append(args)
            return {"goals": ["protect_advantages"]}

        self.completions = []
        self.service = CoachService(
            self.config,
            FakeRpc,
            callback,
            completion_callback=lambda *args, **kwargs: self.completions.append(args),
        )

    def tearDown(self):
        self.service.close()
        self.tmp.cleanup()

    def payload(self, **overrides):
        return dict(
            {
                "run_id": "run_1",
                "app_thread_id": "app_1",
                "model": MODEL,
                "effort": EFFORT,
                "prompt": "Revisa mis objetivos",
                "tool_callback_url": "http://127.0.0.1:5173/api/coach/tools",
                "tool_callback_token": TOKEN,
            },
            **overrides,
        )

    def run_started(self):
        run = self.service.start_turn(self.payload())
        deadline = time.monotonic() + 3
        while not run.turn_id and time.monotonic() < deadline:
            time.sleep(0.001)
        self.assertEqual(run.turn_id, "provider_turn")
        return run

    def notification(self, method, **params):
        self.service._on_message(
            {
                "method": method,
                "params": {"threadId": "provider_thread", "turnId": "provider_turn", **params},
            }
        )

    def test_status_redacts_private_account_details(self):
        status = self.service.status()
        self.assertTrue(status["authenticated"])
        self.assertEqual(status["models"][0]["model"], MODEL)
        self.assertEqual(status["account"], {"plan_type": "plus"})
        self.assertNotIn("private", json.dumps(status))

    def test_image_catalogue_does_not_authorize_attachments(self):
        rpc = self.service.connect()
        original = rpc.request

        def request(method, params, timeout=40):
            if method == "model/list":
                return {
                    "data": [
                        {"model": "legacy"},
                        {"model": "visual", "inputModalities": ["text", "image"]},
                        {"model": "plain", "inputModalities": ["text"]},
                    ]
                }
            return original(method, params, timeout)

        rpc.request = request
        status = self.service.status()
        self.assertEqual([m["image_input"] for m in status["models"]], [None, True, False])
        self.assertFalse(status["replay_image_transport"])
        with self.assertRaises(BridgeError):
            self.service.start_turn(self.payload(images=[{"url": "file:///test.png"}]))
        self.assertNotIn("turn/start", dict(rpc.calls))
        self.assertIsNone(self.service.store.get("run_1"))

    def visual_turn(self, modalities):
        self.service.close()
        self.config = Config(TOKEN, runtime=Path(self.tmp.name), managed_auth=True, desktop=True)
        self.service = CoachService(
            self.config,
            FakeRpc,
            completion_callback=lambda *args, **kw: self.completions.append(args),
        )
        rpc = self.service.connect()
        original = rpc.request

        def request(method, params, timeout=40):
            result = original(method, params, timeout)
            if method == "model/list":
                result["data"][0]["inputModalities"] = modalities
            return result

        rpc.request = request
        self.assertTrue(self.service.status()["replay_image_transport"])
        return self.payload(
            replay={
                "duration": 900,
                "point": 754,
                "phase": "contrast",
                "confirmed": [0, 754],
                "frames": [
                    {
                        "time": t,
                        "width": 1,
                        "height": 1,
                        "rgb": base64.b64encode(zlib.compress(bytes([1, 5, 6, t % 256]))).decode(),
                    }
                    for t in (0, 754)
                ],
            }
        )

    def test_visual_turn_requires_explicit_capability_and_never_falls_back(self):
        for i, modalities in enumerate((None, ["text"], ["image", "text", 2])):
            data = self.visual_turn(modalities)
            data["run_id"] = f"missing_{i}"
            run = self.service.start_turn(data, body_bytes=len(json.dumps(data).encode()))
            self.assertTrue(run.completed.wait(3))
            self.assertEqual(self.service.get_run(run.run_id)["code"], "image_unavailable")
            self.assertNotIn("thread/start", dict(self.service.rpc.calls))
            self.assertNotIn("turn/start", dict(self.service.rpc.calls))

    def test_invalid_visual_input_rejected_before_registration(self):
        data = self.visual_turn(["text", "image"])
        for changes in (
            {"confirmed": [754, 0]},
            {"confirmed": [0]},
            {"phase": "initial"},
            {"point": True},
            {"duration": 753},
            {"extra": "private"},
            {"frames": None},
        ):
            with self.assertRaisesRegex(BridgeError, "^Selección visual inválida$"):
                self.service.start_turn(
                    dict(data, replay=data["replay"] | changes), body_bytes=1024
                )
        with self.assertRaises(BridgeError):
            self.service.start_turn(data)
        with self.assertRaises(BridgeError):
            self.service.start_turn(dict(data, thread_id="old"), body_bytes=1024)
        self.assertIsNone(self.service.store.get("run_1"))
        self.assertNotIn("turn/start", dict(self.service.rpc.calls))

    def test_cancel_during_image_decode_never_starts_inference(self):
        data = self.visual_turn(["text", "image"])

        def cancel_during_decode(*_):
            self.assertTrue(self.service.cancel("run_1")["cancelled"])
            return []

        with patch("coach_bridge.service.confirmed_inputs", side_effect=cancel_during_decode):
            run = self.service.start_turn(data, body_bytes=1024)
        self.assertTrue(run.finished)
        self.assertEqual(self.service.get_run("run_1")["status"], "interrupted")
        self.assertNotIn("thread/start", dict(self.service.rpc.calls))

    def test_visual_echo_cannot_escape_through_stream_recovery_or_callback(self):
        data = self.visual_turn(["text", "image"])
        run = self.service.start_turn(data, body_bytes=len(json.dumps(data).encode()))
        self.assertEqual(run.events.get(timeout=3)["type"], "thread")
        deadline = time.monotonic() + 3
        while not run.turn_id and time.monotonic() < deadline:
            time.sleep(0.001)
        image = dict(self.service.rpc.calls)["turn/start"]["input"][2]["url"]
        for chunk in (image[:3], image[3:]):
            self.notification("item/agentMessage/delta", delta=chunk)
            self.assertEqual(self.service.get_run("run_1")["text"], "")
        self.notification("turn/completed", turn={"id": "provider_turn", "status": "completed"})
        event = run.events.get(timeout=3)
        self.assertEqual(event["code"], "invalid_visual_response")
        self.assertEqual(self.service.get_run("run_1")["text"], "")
        self.assertNotIn(image, repr(self.completions))
        self.assertNotIn(image.encode(), self.service.store.path.read_bytes())

    def test_http_visual_turn_can_be_recovered_without_resending_images(self):
        data = self.visual_turn(["text", "image"])
        server = BridgeServer(("127.0.0.1", 0), make_handler(self.config, self.service))
        worker = threading.Thread(target=server.serve_forever, daemon=True)
        worker.start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        headers = {"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"}
        wire = json.dumps(data, ensure_ascii=False).encode()
        conn = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=3)
        conn.request("POST", "/turn", wire, headers)
        response = conn.getresponse()
        self.assertEqual(response.status, 200)
        self.assertEqual(response.getheader("Cache-Control"), "no-store")
        self.assertEqual(json.loads(response.readline())["type"], "thread")
        response.close()
        conn.close()
        run = self.service.active
        deadline = time.monotonic() + 3
        while not run.turn_id and time.monotonic() < deadline:
            time.sleep(0.001)
        self.assertEqual(run.turn_id, "provider_turn")
        self.notification("item/agentMessage/delta", delta="Revisa el río.")
        self.notification("turn/completed", turn={"id": "provider_turn", "status": "completed"})
        self.notification("item/agentMessage/delta", delta="Tarde")
        conn = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=3)
        conn.request("GET", "/runs/run_1", headers=headers)
        result = json.loads(conn.getresponse().read())
        conn.close()
        self.assertEqual(result["status"], "completed")
        self.assertEqual(result["text"], "Revisa el río.")
        self.assertNotIn("image", json.dumps(result))
        self.assertEqual(sum(m == "turn/start" for m, _ in self.service.rpc.calls), 1)

    def test_visual_disconnect_recovery_and_next_text_turn_are_isolated(self):
        data = self.visual_turn(["text", "image"])
        size = len(json.dumps(data).encode())
        run = self.service.start_turn(data, body_bytes=size)
        self.assertEqual(run.events.get(timeout=3)["type"], "thread")
        deadline = time.monotonic() + 3
        while not run.turn_id and time.monotonic() < deadline:
            time.sleep(0.001)
        self.assertEqual(run.turn_id, "provider_turn")
        rpc = self.service.rpc
        calls = dict(rpc.calls)
        self.assertTrue(calls["thread/start"]["ephemeral"])
        sent = calls["turn/start"]["input"]
        self.assertEqual([x["type"] for x in sent], ["text", "text", "image", "text", "image"])
        self.assertIn("754", sent[3]["text"])
        self.assertNotIn(run.thread_id, self.service.threads)
        self.notification("bridge/disconnected")
        self.assertTrue(run.completed.wait(3))
        self.notification("item/agentMessage/delta", delta="late")
        result = self.service.get_run(run.run_id)
        self.assertEqual(result["code"], "provider_disconnected")
        self.assertEqual(result["text"], "")
        self.assertEqual(self.service.get_run(run.run_id), result)
        with self.assertRaises(BridgeError) as duplicate:
            self.service.start_turn(data, body_bytes=size)
        self.assertEqual(duplicate.exception.code, "duplicate_run")
        self.assertEqual(sum(m == "turn/start" for m, _ in rpc.calls), 1)
        for secret in ("data:image", data["replay"]["frames"][0]["rgb"]):
            self.assertNotIn(secret, json.dumps(result))
            self.assertNotIn(secret, repr(self.completions))
            self.assertNotIn(secret.encode(), self.service.store.path.read_bytes())
        follow = self.service.start_turn(self.payload(run_id="follow", thread_id=run.thread_id))
        self.assertEqual(follow.events.get(timeout=3)["type"], "thread")
        deadline = time.monotonic() + 3
        while not follow.turn_id and time.monotonic() < deadline:
            time.sleep(0.001)
        self.assertEqual(sum(m == "thread/start" for m, _ in rpc.calls), 2)
        self.assertEqual(
            dict(rpc.calls)["turn/start"]["input"], [{"type": "text", "text": data["prompt"]}]
        )
        self.notification("turn/completed", turn={"id": "provider_turn", "status": "completed"})
        self.assertTrue(follow.completed.wait(3))

    def test_thread_and_turn_request_exact_model_and_effort(self):
        self.run_started()
        calls = dict(self.service.rpc.calls)
        self.assertEqual(calls["model/list"]["modelProvider"], "openai")
        self.assertEqual(calls["thread/start"]["model"], MODEL)
        self.assertEqual(calls["thread/start"]["modelProvider"], "openai")
        self.assertEqual(calls["thread/start"]["config"]["model_reasoning_effort"], "high")
        self.assertEqual(calls["turn/start"]["model"], MODEL)
        self.assertEqual(calls["turn/start"]["effort"], "high")

    def test_unavailable_effort_leaves_an_authenticated_account_connected(self):
        rpc = self.service.connect()
        original = rpc.request

        def request(method, params, timeout=40):
            response = original(method, params, timeout)
            if method == "model/list":
                response["data"][0]["supportedReasoningEfforts"] = [{"reasoningEffort": "medium"}]
                response["data"][0]["defaultReasoningEffort"] = "medium"
            return response

        rpc.request = request
        status = self.service.status()
        self.assertTrue(status["authenticated"])
        self.assertEqual(status["models"][0]["efforts"], ["medium"])
        self.assertEqual(status["state"], "ready")
        run = self.service.start_turn(self.payload())
        self.assertTrue(run.completed.wait(3))
        self.assertEqual(self.service.get_run(run.run_id)["code"], "model_unavailable")
        self.assertNotIn("thread/start", dict(rpc.calls))

    def test_free_catalog_without_a_preset_reasoning_effort_can_start(self):
        rpc = self.service.connect()
        original = rpc.request

        def request(method, params, timeout=40):
            if method == "account/read":
                return {"account": {"type": "chatgpt", "planType": "free"}}
            if method == "model/list":
                return {
                    "data": [
                        {"model": "catalog-free", "isDefault": True},
                        {"model": "hidden-model", "hidden": True},
                        {"model": "images-only", "inputModalities": ["image"]},
                    ]
                }
            return original(method, params, timeout)

        rpc.request = request
        status = self.service.status()
        self.assertEqual([entry["model"] for entry in status["models"]], ["catalog-free"])
        self.assertEqual(status["state"], "ready")
        run = self.service.start_turn(self.payload(model="catalog-free", effort=None))
        deadline = time.monotonic() + 3
        while not run.turn_id and time.monotonic() < deadline:
            time.sleep(0.001)
        self.assertEqual(run.turn_id, "provider_turn")
        calls = dict(rpc.calls)
        self.assertEqual(calls["turn/start"]["model"], "catalog-free")
        self.assertNotIn("effort", calls["turn/start"])

    def test_unconfirmed_thread_model_stops_before_inference(self):
        rpc = self.service.connect()
        original = rpc.request
        mismatches = [
            {"model": "gpt-6.1-sol"},
            {"modelProvider": "other"},
            {"reasoningEffort": None},
        ]
        for index, overrides in enumerate(mismatches):
            with self.subTest(overrides=overrides):

                def request(method, params, timeout=40, overrides=overrides):
                    response = original(method, params, timeout)
                    return {**response, **overrides} if method == "thread/start" else response

                rpc.request = request
                run = self.service.start_turn(self.payload(run_id=f"mismatch_{index}"))
                self.assertTrue(run.completed.wait(3))
                self.assertEqual(self.service.get_run(run.run_id)["code"], "model_mismatch")
                self.assertNotIn("turn/start", dict(rpc.calls))

    def test_model_reroute_terminates_the_active_turn_with_a_visible_error(self):
        run = self.run_started()
        self.notification("model/rerouted", turnId="previous_turn", toModel="different")
        self.assertFalse(run.completed.is_set())
        self.notification("model/rerouted", fromModel=MODEL, toModel="different")
        self.assertTrue(run.completed.wait(3))
        self.notification("item/agentMessage/delta", delta="Unexpected reply.")
        self.notification("turn/completed", turn={"id": "provider_turn", "status": "completed"})
        result = self.service.get_run(run.run_id)
        self.assertEqual(result["code"], "model_rerouted")
        self.assertEqual(result["status"], "failed")
        self.assertEqual(result["text"], "")
        self.assertIn("cambió el modelo", result["error"])

    def test_provider_reports_model_availability_and_capacity_errors(self):
        for code in ("modelNotFound", "policyCapacityUnavailable", "usageLimitExceeded"):
            with self.subTest(code=code):
                run = self.service.start_turn(self.payload(run_id=code))
                deadline = time.monotonic() + 3
                while not run.turn_id and time.monotonic() < deadline:
                    time.sleep(0.001)
                self.assertTrue(run.turn_id)
                self.notification(
                    "turn/completed",
                    turn={
                        "id": "provider_turn",
                        "status": "failed",
                        "error": {"codexErrorInfo": code, "message": "private provider diagnostic"},
                    },
                )
                result = self.service.get_run(code)
                self.assertEqual(result["code"], code)
                self.assertNotIn("private provider diagnostic", result["error"])

    def test_anonymous_account_can_log_in_without_loading_model_catalog(self):
        self.service.connect()
        original = self.service.rpc.request

        def request(method, params, timeout=40):
            if method == "account/read":
                return {"account": None}
            if method == "model/list":
                raise AssertionError("No catalog before sign-in")
            return original(method, params, timeout)

        self.service.rpc.request = request
        status = self.service.status()
        self.assertTrue(status["connected"])
        self.assertFalse(status["authenticated"])
        self.assertEqual(status["state"], "auth_required")
        self.assertIn("login_id", self.service.login("browser"))

    def test_catalog_failure_does_not_report_a_missing_codex_or_disconnected_account(self):
        self.service.connect()
        original = self.service.rpc.request

        def request(method, params, timeout=40):
            if method == "model/list":
                raise RpcError("synthetic offline catalog")
            return original(method, params, timeout)

        self.service.rpc.request = request
        status = self.service.status()
        self.assertTrue(status["connected"] and status["authenticated"])
        self.assertEqual(status["code"], "models_unavailable")

    def test_dead_or_unresponsive_provider_is_recreated_on_next_status_check(self):
        self.service.connect()
        old = self.service.rpc
        old.request = lambda *args, **kwargs: (_ for _ in ()).throw(
            RpcError("synthetic stale connection", "provider_timeout")
        )
        status = self.service.status()
        self.assertTrue(status["authenticated"])
        self.assertIsNot(old, self.service.rpc)
        self.assertFalse(old.connected)

    def test_repair_refuses_to_interrupt_or_resubmit_an_active_response(self):
        self.run_started()
        rpc = self.service.rpc
        with self.assertRaises(BridgeError) as caught:
            self.service.recover()
        self.assertEqual(caught.exception.code, "busy")
        self.assertIs(self.service.rpc, rpc)
        self.assertTrue(rpc.connected)

    def test_desktop_opens_only_official_login_and_uses_a_private_session(self):
        from dataclasses import replace

        self.service.close()
        self.service = CoachService(
            replace(self.config, desktop=True, managed_auth=True, port=0),
            FakeRpc,
        )
        with patch("coach_bridge.service.webbrowser.open", return_value=True) as browser:
            self.assertEqual(
                self.service.login("device"), {"login_id": "login1", "user_code": "code1"}
            )
            browser.assert_called_once_with("https://auth.openai.com/codex/device", new=2)
            original = self.service.rpc.request

            def request(method, params, timeout=40):
                if method == "account/login/start":
                    return {"loginId": "foreign", "authUrl": "https://auth.openai.com.example.net/"}
                return original(method, params, timeout)

            self.service.rpc.request = request
            with self.assertRaises(BridgeError):
                self.service.login("browser")
            self.assertEqual(browser.call_count, 1)
        self.assertEqual(self.service.logout(), {"ok": True})

    def test_desktop_allows_training_drafts_but_not_decisions(self):
        from dataclasses import replace

        self.service.close()
        self.service = CoachService(
            replace(self.config, desktop=True, managed_auth=True, port=0),
            FakeRpc,
            lambda *args: self.callbacks.append(args) or {"match": "synthetic"},
        )
        self.run_started()
        started = next(
            params for method, params in self.service.rpc.calls if method == "thread/start"
        )
        names = {tool["name"] for tool in started["dynamicTools"]}
        self.assertIn("get_match_evidence", names)
        self.assertNotIn("research_coaching", names)
        self.assertIn("save_training_plan", names)
        self.assertIn("propose_goal", names)
        self.assertNotIn("update_coaching_workspace", names)
        fixture = Path(__file__).parents[1] / "web/tests/fixtures/personal-proposal.json"
        goal = json.loads(fixture.read_text(encoding="utf-8"))
        for tool, arguments, expect_success in (
            ("get_coaching_context", {}, True),
            ("save_training_plan", {"goals": [goal]}, True),
            ("propose_goal", goal, True),
            ("apply", {}, False),
            ("update_coaching_workspace", {}, False),
        ):
            self.service._server_request(
                {
                    "id": 31,
                    "method": "item/tool/call",
                    "params": {
                        "threadId": "provider_thread",
                        "turnId": "provider_turn",
                        "tool": tool,
                        "arguments": arguments,
                    },
                }
            )
            self.assertEqual(self.service.rpc.sent[-1]["result"]["success"], expect_success)
        self.assertEqual(len(self.callbacks), 3)

    def test_managed_auth_can_be_disconnected_inside_application(self):
        from dataclasses import replace

        self.service.config = replace(self.config, managed_auth=True)
        self.assertTrue(self.service.status()["can_logout"])
        self.service.logout()
        self.assertIn(("account/logout", {}), self.service.rpc.calls)

    def test_cancel_pending_login_releases_the_provider_callback(self):
        self.service.login("browser")
        self.service.cancel_login()
        self.assertEqual(self.service._login["status"], "idle")
        self.assertIn(("account/login/cancel", {"loginId": "login1"}), self.service.rpc.calls)

    def test_final_text_and_usage_persisted_without_callback_token(self):
        run = self.run_started()
        self.notification("item/agentMessage/delta", delta="Consultando datos. ")
        self.notification(
            "item/completed",
            item={
                "type": "agentMessage",
                "id": "a",
                "phase": "commentary",
                "text": "Consultando datos.",
            },
        )
        self.notification("item/agentMessage/delta", delta="Ejercicio observable.")
        self.notification(
            "item/completed",
            item={
                "type": "agentMessage",
                "id": "b",
                "phase": "final_answer",
                "text": "Ejercicio observable.",
            },
        )
        self.notification(
            "thread/tokenUsage/updated",
            tokenUsage={"last": {"inputTokens": 500, "outputTokens": 20}},
        )
        self.notification("turn/completed", turn={"id": "provider_turn", "status": "completed"})
        result = self.service.get_run("run_1")
        self.assertEqual(result["text"], "Ejercicio observable.")
        self.assertEqual(result["usage"]["inputTokens"], 500)
        self.assertEqual(result["status"], "completed")
        self.assertEqual(run.callback_token, "")
        self.assertNotIn(
            TOKEN, (Path(self.tmp.name) / "runs.sqlite3").read_bytes().decode(errors="ignore")
        )

    def test_usage_notification_without_turn_id_is_accepted(self):
        self.run_started()
        self.service._on_message(
            {
                "method": "thread/tokenUsage/updated",
                "params": {
                    "threadId": "provider_thread",
                    "tokenUsage": {"last": {"inputTokens": 123}},
                },
            }
        )
        self.notification("turn/completed", turn={"id": "provider_turn", "status": "completed"})
        self.assertEqual(self.service.get_run("run_1")["usage"]["inputTokens"], 123)
        self.assertEqual(self.service.get_run("run_1")["usage"]["scope"], "last_model_request")

    def test_cumulative_usage_includes_all_requests_without_double_counting_reports(self):
        self.run_started()
        for total, last in ((500, 500), (1400, 900), (1400, 900)):
            self.notification(
                "thread/tokenUsage/updated",
                tokenUsage={
                    "total": {"inputTokens": total, "outputTokens": 50, "cachedInputTokens": 300},
                    "last": {"inputTokens": last, "outputTokens": 10},
                },
            )
        self.notification("turn/completed", turn={"id": "provider_turn", "status": "completed"})
        usage = self.service.get_run("run_1")["usage"]
        self.assertEqual(usage["inputTokens"], 1400)
        self.assertEqual(usage["cachedInputTokens"], 300)
        self.assertEqual(usage["scope"], "app_turn")
        self.assertEqual(usage["diagnostics"]["usage_reports"], 2)
        self.assertEqual(usage["diagnostics"]["app_turns"], 1)

    def test_an_old_turn_cannot_replace_usage_and_failed_turn_keeps_partial_counters(self):
        self.run_started()
        self.notification("thread/tokenUsage/updated", tokenUsage={"total": {"inputTokens": 600}})
        self.notification(
            "thread/tokenUsage/updated",
            turnId="old_turn",
            tokenUsage={"total": {"inputTokens": 99999}},
        )
        self.notification("turn/completed", turn={"id": "provider_turn", "status": "failed"})
        self.assertEqual(self.service.get_run("run_1")["usage"]["inputTokens"], 600)
        self.assertEqual(self.service.get_run("run_1")["status"], "failed")

    def test_stable_application_policy_is_sent_once_as_developer_instructions(self):
        self.service.start_turn(self.payload(instructions="Stable coaching policy"))
        deadline = time.monotonic() + 3
        while not self.service.active.turn_id and time.monotonic() < deadline:
            time.sleep(0.001)
        params = next(p for method, p in self.service.rpc.calls if method == "thread/start")
        self.assertEqual(params["developerInstructions"], "Stable coaching policy")
        self.assertNotEqual(params["baseInstructions"], params["developerInstructions"])
        self.assertTrue(params["ephemeral"])
        self.assertFalse(params["allowProviderModelFallback"])

    def test_targeted_and_memory_tools_validate_their_paging_arguments(self):
        self.assertEqual(
            validate_arguments("get_match_evidence", {"match_id": "EUW1_123", "at_seconds": 990}),
            {"match_id": "EUW1_123", "at_seconds": 990},
        )
        for name, args in (
            ("get_conversation_memory", {"query": "perseguir", "limit": 99}),
            ("get_coaching_context", {"section": "secrets"}),
            ("get_match", {"match_id": "EUW1_123", "section": "shell"}),
            ("list_matches", {"offset": -1}),
        ):
            with self.assertRaises(ValueError):
                validate_arguments(name, args)

    def test_completion_callback_is_bound_to_original_app_and_run(self):
        run = self.run_started()
        self.notification("turn/completed", turn={"id": "provider_turn", "status": "completed"})
        deadline = time.monotonic() + 2
        while not self.completions and time.monotonic() < deadline:
            time.sleep(0.001)
        url, token, payload = self.completions[0]
        self.assertEqual(url, "http://127.0.0.1:5173/api/coach/runs/run_1/complete")
        self.assertEqual(token, TOKEN)
        self.assertEqual(payload["thread_id"], "app_1")
        self.assertEqual(payload["status"], "completed")
        self.assertEqual(run.callback_token, "")

    def test_unknown_or_mismatched_events_cannot_complete_run(self):
        self.run_started()
        self.service._on_message(
            {
                "method": "turn/completed",
                "params": {
                    "threadId": "foreign",
                    "turn": {"id": "provider_turn", "status": "completed"},
                },
            }
        )
        self.assertEqual(self.service.get_run("run_1")["status"], "running")

    def test_only_known_tool_and_matching_run_calls_application(self):
        self.run_started()
        self.service._server_request(
            {
                "id": 70,
                "method": "item/tool/call",
                "params": {
                    "threadId": "provider_thread",
                    "turnId": "provider_turn",
                    "tool": "get_coaching_context",
                    "arguments": {},
                },
            }
        )
        self.assertEqual(len(self.callbacks), 1)
        self.assertEqual(self.callbacks[0][-1], "run_1")
        self.assertEqual(self.service.rpc.sent[-1]["result"]["success"], True)
        self.service._server_request(
            {
                "id": 71,
                "method": "item/tool/call",
                "params": {
                    "threadId": "provider_thread",
                    "turnId": "provider_turn",
                    "tool": "execute_shell",
                    "arguments": {"command": "secret"},
                },
            }
        )
        self.assertEqual(len(self.callbacks), 1)
        self.assertFalse(self.service.rpc.sent[-1]["result"]["success"])
        self.assertNotIn("secret", json.dumps(self.service.rpc.sent[-1]))

    def test_approvals_denied_and_unknown_server_requests_rejected(self):
        self.service.connect()
        self.service._server_request(
            {"id": 1, "method": "item/commandExecution/requestApproval", "params": {}}
        )
        self.assertEqual(self.service.rpc.sent[-1]["result"], {"decision": "decline"})
        self.service._server_request(
            {"id": 2, "method": "item/permissions/requestApproval", "params": {}}
        )
        self.assertEqual(self.service.rpc.sent[-1]["result"]["permissions"], {})

    def test_plan_tool_reaches_the_application_with_validated_nested_goals(self):
        self.run_started()
        path = Path(__file__).parents[1] / "web/tests/fixtures/personal-proposal.json"
        plan = {"goals": [json.loads(path.read_text(encoding="utf-8"))]}
        self.service._server_request(
            {
                "id": 90,
                "method": "item/tool/call",
                "params": {
                    "threadId": "provider_thread",
                    "turnId": "provider_turn",
                    "tool": "save_training_plan",
                    "arguments": plan,
                },
            }
        )
        self.assertEqual(self.callbacks[0][3], "save_training_plan")
        self.assertEqual(self.callbacks[0][4], plan)
        self.assertTrue(self.service.rpc.sent[-1]["result"]["success"])
        for invalid in [
            {"goals": []},
            {"goals": plan["goals"] * 3},
            {"goals": [{**plan["goals"][0], "review_after_games": True}]},
            {"goals": [{**plan["goals"][0], "monitor_metrics": "deaths"}]},
            {"goals": [{**plan["goals"][0], "execute_shell": "unexpected"}]},
        ]:
            with self.assertRaises(ValueError):
                validate_arguments("save_training_plan", invalid)
        self.service._server_request({"id": 3, "method": "secrets/read", "params": {}})
        self.assertEqual(self.service.rpc.sent[-1]["error"]["code"], -32601)

    def test_workspace_tool_accepts_finite_sections_and_rejects_unbounded_content(self):
        data = {
            "conversation_title": "Elegir cuándo pelear",
            "evolution_reviews": [
                {
                    "goal_id": "goal-1",
                    "definition": {
                        "version": 1,
                        "sections": [
                            {
                                "kind": "reflections",
                                "title": "Qué viste antes de entrar",
                                "questions": ["¿A qué rivales veías?"],
                            },
                            {
                                "kind": "moments",
                                "title": "Después del minuto 20",
                                "sources": ["late_player_deaths"],
                            },
                        ],
                    },
                }
            ],
        }
        self.assertEqual(validate_arguments("update_coaching_workspace", data), data)
        for invalid in [
            {"execute_shell": "unexpected"},
            {"evolution_reviews": []},
            {"conversation_title": "x" * 81},
            {
                "evolution_reviews": [
                    {
                        "goal_id": "goal-1",
                        "definition": {
                            "version": 1,
                            "sections": [{"kind": "code", "title": "Execute"}],
                        },
                    }
                ]
            },
        ]:
            with self.assertRaises(ValueError):
                validate_arguments("update_coaching_workspace", invalid)

    def test_busy_and_duplicate_runs_never_infer_twice(self):
        self.run_started()
        with self.assertRaises(BridgeError) as caught:
            self.service.start_turn(self.payload(run_id="run_2"))
        self.assertEqual(caught.exception.status, 409)
        self.service.cancel("run_1")
        self.assertEqual(self.service.get_run("run_1")["status"], "interrupted")
        with self.assertRaises(BridgeError) as caught:
            self.service.start_turn(self.payload())
        self.assertEqual(caught.exception.code, "duplicate_run")

    def test_callback_ssrf_and_model_override_rejected(self):
        for url in (
            "http://evil.test/api/coach/tools",
            "http://127.0.0.1:5173/api/export",
            "http://127.0.0.1:5173/api/coach/tools?redirect=1",
            "http://secret@127.0.0.1:5173/api/coach/tools",
        ):
            with self.subTest(url=url), self.assertRaises(BridgeError):
                self.service.start_turn(self.payload(tool_callback_url=url))
        with self.assertRaises(BridgeError):
            self.service.start_turn(self.payload(tool_callback_token="wrong"))
        run = self.service.start_turn(self.payload(model="different-model"))
        self.assertTrue(run.completed.wait(3))
        self.assertEqual(self.service.get_run(run.run_id)["code"], "model_unavailable")
        self.assertNotIn("thread/start", dict(self.service.rpc.calls))

    def test_shared_auth_logout_does_not_modify_codex_session(self):
        with self.assertRaises(BridgeError) as caught:
            self.service.logout()
        self.assertEqual(caught.exception.code, "shared_auth")
        self.assertIsNone(self.service.rpc)

    def test_service_close_is_idempotent_and_interrupts_active_turn(self):
        self.run_started()
        rpc = self.service.rpc
        self.service.close()
        self.service.close()
        self.assertFalse(rpc.connected)
        self.assertEqual(self.service.get_run("run_1")["status"], "interrupted")

    def test_device_login_maps_documented_fields(self):
        login = self.service.login("device")
        self.assertEqual(login["login_id"], "login1")
        self.assertEqual(login["user_code"], "code1")
        self.assertNotIn("token", json.dumps(login))

    def test_live_provider_thread_reused_without_external_resume(self):
        self.run_started()
        self.notification("turn/completed", turn={"id": "provider_turn", "status": "completed"})
        second = self.service.start_turn(self.payload(run_id="run_2", thread_id="provider_thread"))
        deadline = time.monotonic() + 3
        while not second.turn_id and time.monotonic() < deadline:
            time.sleep(0.001)
        starts = [name for name, _ in self.service.rpc.calls if name == "thread/start"]
        self.assertEqual(starts, ["thread/start"])


class ConfigAndJournalTests(unittest.TestCase):
    def test_installed_auth_is_private_and_ignores_inherited_user_configuration(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            unrelated = root / "unrelated"
            unrelated.mkdir()
            (unrelated / "config.toml").write_text("this is not valid TOML !")
            with patch.dict(os.environ, {"CODEX_HOME": str(unrelated)}):
                config = Config(TOKEN, runtime=root / "runtime", managed_auth=True)
                command = config.command()
                env = config.process_env()
                self.assertEqual(env["CODEX_HOME"], str(root / "runtime/auth"))
                self.assertIn('cli_auth_credentials_store="file"', command)
                self.assertEqual(os.environ["CODEX_HOME"], str(unrelated))

    def test_secrets_not_in_subprocess_environment(self):
        with patch.dict(
            os.environ,
            {
                "SOLOQ_COACH_BRIDGE_TOKEN": TOKEN,
                "RIOT_API_KEY": "private_riot",
                "OPENAI_API_KEY": "private_api",
            },
        ):
            env = Config(TOKEN).process_env()
        self.assertNotIn("SOLOQ_COACH_BRIDGE_TOKEN", env)
        self.assertNotIn("RIOT_API_KEY", env)
        self.assertNotIn("OPENAI_API_KEY", env)

    def test_codex_process_disables_shell_apps_agents_and_web(self):
        with tempfile.TemporaryDirectory() as tmp:
            command = Config(TOKEN, runtime=Path(tmp)).command()
        for flag in (
            "features.shell_tool=false",
            "features.apps=false",
            "features.multi_agent=false",
            'sandbox_mode="read-only"',
            'web_search="disabled"',
        ):
            self.assertIn(flag, command)

    def test_restart_interrupts_unfinished_run_and_retains_completed(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "runs.sqlite3"
            store = RunStore(path)
            store.save("run", {"status": "running"})
            store.save("finished", {"status": "completed", "text": "Saved"})
            recovered = RunStore(path)
            self.assertEqual(recovered.get("run")["status"], "interrupted")
            self.assertEqual(recovered.get("finished")["text"], "Saved")

    def test_tool_argument_limits(self):
        for name, args in (
            ("list_matches", {"limit": 31}),
            ("list_matches", {"limit": True}),
            ("compare_recent_matches", {"games": 21}),
            ("get_match", {"match_id": "../../secret"}),
            ("get_coaching_context", {"shell": "ls"}),
            ("propose_goal", {"focus": "x"}),
        ):
            with self.subTest(name=name, args=args), self.assertRaises(ValueError):
                validate_arguments(name, args)


class HttpTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.config = Config(TOKEN, runtime=Path(self.tmp.name))
        self.service = CoachService(self.config, FakeRpc)
        self.server = BridgeServer(("127.0.0.1", 0), make_handler(self.config, self.service))
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.service.close()
        self.tmp.cleanup()

    def request(self, path, method="GET", body=None, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=3)
        conn.request(method, path, body, headers or {})
        response = conn.getresponse()
        result = response.status, json.loads(response.read())
        conn.close()
        return result

    def test_authenticated_visual_body_uses_wire_size_and_rejects_repeated_fields(self):
        headers = {"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"}
        wire = '{"prompt":"¿Qué pasó?","replay":{}}'.encode()
        with patch.object(self.service, "start_turn", side_effect=BridgeError("fixture")) as start:
            self.assertEqual(self.request("/turn", "POST", wire, headers)[0], 400)
            start.assert_called_once_with(json.loads(wire), body_bytes=len(wire))
            duplicate = b'{"replay":{"frames":[],"frames":null}}'
            self.assertEqual(self.request("/turn", "POST", duplicate, headers)[0], 400)
            self.assertEqual(start.call_count, 1)

    def test_health_public_and_status_requires_bearer(self):
        self.assertEqual(self.request("/health")[0], 200)
        self.assertEqual(self.request("/status")[0], 401)
        self.assertEqual(
            self.request("/status", headers={"Authorization": f"Bearer {TOKEN}"})[0], 200
        )

    def test_dns_rebinding_and_foreign_origin_rejected(self):
        self.assertEqual(self.request("/health", headers={"Host": "evil.example"})[0], 403)
        self.assertEqual(
            self.request("/health", headers={"Origin": "https://evil.example"})[0], 403
        )

    def test_cross_origin_mutation_and_non_json_rejected(self):
        headers = {
            "Authorization": f"Bearer {TOKEN}",
            "Content-Type": "application/json",
            "Origin": "https://evil.example",
        }
        self.assertEqual(self.request("/auth/login", "POST", "{}", headers)[0], 403)
        headers.pop("Origin")
        headers["Content-Type"] = "text/plain"
        self.assertEqual(self.request("/auth/login", "POST", "{}", headers)[0], 415)


class ProtocolTests(unittest.TestCase):
    def test_timed_out_provider_is_terminated_instead_of_left_permanently_connected(self):
        script = "import sys,time;sys.stdin.readline();time.sleep(30)"
        with tempfile.TemporaryDirectory() as tmp:
            rpc = CodexRpc([sys.executable, "-u", "-c", script], tmp, dict(os.environ))
            try:
                with self.assertRaises(RpcError) as caught:
                    rpc.request("initialize", {}, timeout=0.2)
                self.assertEqual(caught.exception.code, "provider_timeout")
                self.assertFalse(rpc.connected)
                self.assertIsNotNone(rpc.process.poll())
            finally:
                rpc.close()

    def test_closed_stdout_is_disconnected_even_when_the_process_still_lives(self):
        script = "import os,time;os.close(1);time.sleep(30)"
        with tempfile.TemporaryDirectory() as tmp:
            rpc = CodexRpc([sys.executable, "-u", "-c", script], tmp, dict(os.environ))
            try:
                rpc.reader.join(timeout=3)
                self.assertFalse(rpc.connected)
                self.assertIsNone(rpc.process.poll())
            finally:
                rpc.close()

    def test_rpc_correlates_response_and_terminates_child_on_repeated_close(self):
        script = (
            "import sys,json\n"
            "for line in sys.stdin:\n"
            " message=json.loads(line)\n"
            " if 'id' in message:\n"
            "  print(json.dumps({'method':'notice','params':{}}),flush=True)\n"
            "  print(json.dumps({'id':message['id'],'result':{'ok':True}}),flush=True)\n"
        )
        with tempfile.TemporaryDirectory() as tmp:
            messages = []
            rpc = CodexRpc(
                [sys.executable, "-u", "-c", script], tmp, dict(os.environ), messages.append
            )
            try:
                self.assertEqual(rpc.request("test", {}, timeout=3), {"ok": True})
                self.assertTrue(any(item["method"] == "notice" for item in messages))
            finally:
                rpc.close()
                rpc.close()
            self.assertIsNotNone(rpc.process.poll())


if __name__ == "__main__":
    unittest.main()
