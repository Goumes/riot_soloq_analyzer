"""Run from the repository root with python -m experiments.desktop-coach.replay_images_check."""

import base64
import json
import subprocess
import zlib
from pathlib import Path

from coach_bridge.replay_images import replay_inputs

body = subprocess.check_output(["node", Path(__file__).with_name("replay-images.mjs")])
times = (0, 754, 900)
inputs = replay_inputs(json.loads(body), confirmed=times, duration=900, body_bytes=len(body))
for time, item in zip(times, inputs[1::2], strict=True):
    png = base64.b64decode(item["url"].split(",")[1])
    rows = zlib.decompress(png[41:-16])
    assert len(rows) == 270 * (1 + 480 * 3)
    assert rows[:4] == bytes([0, time % 256, 2, 2])
    assert rows[-3:] == bytes([time % 256, 1918 % 256, 1078 % 256])
print(f"{len(times)} capturas sintéticas, {len(body)} bytes de JSON, sin proveedor")
