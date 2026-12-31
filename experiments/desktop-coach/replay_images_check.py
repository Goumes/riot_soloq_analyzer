"""Measure synthetic UTF-8 envelopes without contacting a bridge or provider."""

import base64
import json
import subprocess
import zlib
from pathlib import Path

from coach_bridge.config import MAX_BODY
from coach_bridge.replay_images import replay_inputs

bodies = subprocess.check_output(
    ["node", "--experimental-transform-types", Path(__file__).with_name("replay-images.mjs")]
).splitlines()
times = (0, 754, 900)


def encode(turn: dict) -> bytes:
    return json.dumps(turn, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


for body, confirmed in zip(bodies, ((), (754,), times), strict=True):
    turn = json.loads(body)
    assert tuple(turn.get("replay_seconds", ())) == confirmed
    sources = json.loads(turn["prompt"])["source_inventory"]["sources"]
    assert len(sources) == len(confirmed)
    assert all(source["type"] == "replay" for source in sources)
    frames = turn.get("replay_images", [])
    assert tuple(frame["time"] for frame in frames) == confirmed
    assert len(body) <= MAX_BODY
    if confirmed:
        inputs = replay_inputs(
            frames,
            confirmed=confirmed,
            duration=900,
            body_bytes=len(body),
        )
        for time, item in zip(confirmed, inputs[1::2], strict=True):
            png = base64.b64decode(item["url"].split(",")[1])
            rows = zlib.decompress(png[41:-16])
            assert len(rows) == 270 * (1 + 480 * 3)
            assert rows[:4] == bytes([0, time % 256, 2, 2])
            assert rows[-3:] == bytes([time % 256, 1918 % 256, 1078 % 256])
    print(f"{len(confirmed)} capturas, {len(body)} bytes, margen {MAX_BODY - len(body)}")

assert confirmed == times
turn["prompt"] += "ñ" * ((MAX_BODY - len(body)) // 2 + 1)
try:
    replay_inputs(frames, confirmed=times, duration=900, body_bytes=len(encode(turn)))
except ValueError:
    print("Exceso rechazado sin proveedor")
else:
    raise AssertionError("El límite debe medirse en bytes UTF-8")
