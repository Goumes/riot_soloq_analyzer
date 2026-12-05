import os
import signal
import threading
from pathlib import Path

from coach_bridge.config import Config
from coach_bridge.server import create_server
from coach_bridge.service import CoachService
from coach_bridge.tools import post_json
from test_coach_bridge import FakeRpc

TEXT = "Respuesta sintética del puente local."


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
service = CoachService(config, CompletingRpc, completion_callback=completion_callback)
signal.signal(signal.SIGTERM, terminate)
with create_server(config, service) as server:
    try:
        print("Synthetic bridge ready on 8876", flush=True)
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        service.close()
