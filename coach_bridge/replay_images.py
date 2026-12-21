"""Experimental in-memory codec. The HTTP service does not accept images yet."""

import base64
import binascii
import struct
import zlib

from .config import MAX_BODY


def _check(condition: bool) -> None:
    if not condition:
        raise ValueError("Selección visual inválida")


def _chunk(kind: bytes, data: bytes) -> bytes:
    payload = kind + data
    return struct.pack(">I", len(data)) + payload + struct.pack(">I", zlib.crc32(payload))


def _image(frame: dict) -> str:
    width, height, encoded = frame["width"], frame["height"], frame["rgb"]
    _check(type(width) is int and 1 <= width <= 480)
    _check(type(height) is int and 1 <= height <= 270)
    _check(isinstance(encoded, str) and len(encoded) == 4 * width * height and "=" not in encoded)
    try:
        pixels = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error):
        raise ValueError("Selección visual inválida") from None
    stride = 3 * width
    rows = b"".join(b"\0" + pixels[i : i + stride] for i in range(0, len(pixels), stride))
    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    png = (
        b"\x89PNG\r\n\x1a\n"
        + _chunk(b"IHDR", header)
        + _chunk(b"IDAT", zlib.compress(rows))
        + _chunk(b"IEND", b"")
    )
    return "data:image/png;base64," + base64.b64encode(png).decode("ascii")


def replay_inputs(
    frames: list, *, confirmed: tuple[int, ...], duration: int, body_bytes: int
) -> list[dict]:
    """Build fresh turn inputs from host-confirmed seconds, never from paths or URLs."""
    _check(type(body_bytes) is int and 0 < body_bytes <= MAX_BODY)
    _check(type(duration) is int and duration > 0)
    _check(isinstance(frames, list) and 1 <= len(frames) <= 3 and len(frames) == len(confirmed))
    result = []
    seen = set()
    for frame, expected in zip(frames, confirmed, strict=True):
        _check(isinstance(frame, dict) and frame.keys() == {"time", "width", "height", "rgb"})
        time = frame["time"]
        _check(type(time) is int and type(expected) is int and 0 <= time == expected <= duration)
        _check(time not in seen)
        seen.add(time)
        result.append({"type": "text", "text": f"Captura de repetición en el segundo {time}."})
        result.append({"type": "image", "url": _image(frame)})
    return result
