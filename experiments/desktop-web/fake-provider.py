import os
import signal
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from coach_bridge.config import Config
from coach_bridge.server import create_server
from coach_bridge.service import CoachService
from coach_bridge.tools import post_json
from test_coach_bridge import FakeRpc

TEXT = "Respuesta sintética del puente local."
CONCURRENT_MODE = os.environ.get("SOLOQ_DESKTOP_WEB_CONCURRENT")
TERMINAL_RELEASE = Path(".runtime/release-terminal")


class TerminalGate:
    def __init__(self, events):
        self.events = events

    def __getattr__(self, name):
        return getattr(self.events, name)

    def get(self, *args, **kwargs):
        event = self.events.get(*args, **kwargs)
        if event["type"] in {"done", "error"}:
            print("Bridge held the terminal stream event", flush=True)
            deadline = time.monotonic() + 15
            while not TERMINAL_RELEASE.exists():
                if time.monotonic() >= deadline:
                    raise TimeoutError("Terminal test gate was not released")
                time.sleep(0.02)
            print("Bridge released the terminal stream event", flush=True)
        return event


class GatedCoachService(CoachService):
    def start_turn(self, data):
        run = super().start_turn(data)
        run.events = TerminalGate(run.events)
        return run

    def get_run(self, run_id):
        result = super().get_run(run_id)
        if not TERMINAL_RELEASE.exists():
            print("Bridge reconciliation requested before release", flush=True)
            return {"status": "running"}
        return result


class CompletingRpc(FakeRpc):
    def request(self, method, params, timeout=40):
        result = super().request(method, params, timeout)
        if method == "turn/start":
            print("Synthetic provider inference", flush=True)
            threading.Timer(0.25, self.complete).start()
        return result

    def complete(self):
        def event(method, **params):
            self.handler(
                {
                    "method": method,
                    "params": {
                        "threadId": "provider_thread",
                        "turnId": "provider_turn",
                        **params,
                    },
                }
            )

        event("item/agentMessage/delta", delta=TEXT)
        event(
            "item/completed",
            item={
                "type": "agentMessage",
                "id": "test-item",
                "phase": "final_answer",
                "text": TEXT,
            },
        )
        event("turn/completed", turn={"id": "provider_turn", "status": "completed"})


def completion_callback(url, token, payload, timeout):
    if CONCURRENT_MODE in {"1", "hold-terminal"}:
        barrier = threading.Barrier(2, timeout=timeout)

        def deliver():
            barrier.wait()
            started = time.monotonic()
            result = post_json(url, token, payload, timeout)
            return started, time.monotonic(), result

        with ThreadPoolExecutor(max_workers=2) as pool:
            first = pool.submit(deliver)
            second = pool.submit(deliver)
            first, second = first.result(), second.result()
        if max(first[0], second[0]) >= min(first[1], second[1]):
            raise RuntimeError("The callback requests did not overlap")
        if any(delivery[2] != {"ok": True, "status": "completed"} for delivery in (first, second)):
            raise RuntimeError("The callback responses did not confirm the same completed turn")
        print("Worker accepted two overlapping completion callbacks", flush=True)
        return first[2]

    result = post_json(url, token, payload, timeout)
    print("Worker accepted completion callback", flush=True)
    post_json(url, token, payload, timeout)
    print("Worker accepted repeated completion callback", flush=True)
    return result


def terminate(_signum, _frame):
    raise KeyboardInterrupt


config = Config(
    os.environ["SOLOQ_COACH_BRIDGE_TOKEN"],
    "http://127.0.0.1:5186",
    8876,
    Path(".runtime/bridge"),
    managed_auth=True,
)
service_class = GatedCoachService if CONCURRENT_MODE == "hold-terminal" else CoachService
service = service_class(config, CompletingRpc, completion_callback=completion_callback)
signal.signal(signal.SIGTERM, terminate)
with create_server(config, service) as server:
    try:
        print("Synthetic bridge ready on 8876", flush=True)
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        service.close()
