import base64
import struct
import unittest
import zlib

from coach_bridge.config import MAX_BODY
from coach_bridge.replay_images import replay_inputs

FRAME = {
    "time": 0,
    "width": 1,
    "height": 1,
    "rgb": base64.b64encode(zlib.compress(bytes([1, 5, 6, 7]))).decode(),
}


class ReplayInputsTest(unittest.TestCase):
    def test_selected_only(self):
        items = replay_inputs(
            [FRAME, dict(FRAME, time=754)], confirmed=(0, 754), duration=754, body_bytes=200
        )
        self.assertEqual([item["type"] for item in items], ["text", "image"] * 2)
        self.assertIn("754", items[2]["text"])
        png = base64.b64decode(items[1]["url"].split(",")[1])
        self.assertEqual(png[:8], b"\x89PNG\r\n\x1a\n")
        self.assertEqual(struct.unpack(">II", png[16:24]), (1, 1))
        self.assertEqual(zlib.decompress(png[41:-16]), bytes([1, 5, 6, 7]))

    def test_reject_invalid_without_echoing_data(self):
        for patch in (
            {"width": 1921},
            {"height": 1081},
            {"height": True},
            {"time": False},
            {"rgb": "AA=="},
            {"rgb": "????"},
            {"rgb": "file:///test"},
            {"url": "https://example.invalid"},
            {"time": 1},
        ):
            with self.assertRaisesRegex(ValueError, "^Selección visual inválida$"):
                replay_inputs([FRAME | patch], confirmed=(0,), duration=754, body_bytes=200)

    def test_exact_stream_only(self):
        stream = base64.b64decode(FRAME["rgb"])
        for invalid in (
            stream[:-1],
            stream + stream,
            stream + b"hidden",
            zlib.compress(bytes([0, 5, 6, 7])),
            zlib.compress(bytes(100000)),
        ):
            with self.assertRaisesRegex(ValueError, "^Selección visual inválida$"):
                replay_inputs(
                    [FRAME | {"rgb": base64.b64encode(invalid).decode()}],
                    confirmed=(0,),
                    duration=900,
                    body_bytes=1000,
                )

    def test_limits(self):
        for times, size in [
            ((), 100),
            ((0, 0), 200),
            ((755,), 200),
            ((0, 1, 2, 3), 500),
            ((0,), MAX_BODY + 1),
        ]:
            with self.assertRaises(ValueError):
                replay_inputs(
                    [dict(FRAME, time=t) for t in times],
                    confirmed=times,
                    duration=754,
                    body_bytes=size,
                )
