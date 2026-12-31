"""One confirmed desktop turn. No file names, URLs or encoded image containers."""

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
    _check(type(width) is int and 1 <= width <= 1920)
    _check(type(height) is int and 1 <= height <= 1080)
    _check(isinstance(encoded, str) and 0 < len(encoded) <= MAX_BODY)
    stride = 1 + 3 * width
    expected = stride * height
    try:
        packed = base64.b64decode(encoded, validate=True)
        _check(base64.b64encode(packed).decode("ascii") == encoded)
        decoder = zlib.decompressobj()
        rows = decoder.decompress(packed, expected + 1)
    except (ValueError, binascii.Error, zlib.error):
        raise ValueError("Selección visual inválida") from None
    _check(decoder.eof and not decoder.unused_data and not decoder.unconsumed_tail)
    _check(len(rows) == expected and all(kind == 1 for kind in rows[::stride]))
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
    _check(type(body_bytes) is int and 0 < body_bytes <= MAX_BODY)
    _check(type(duration) is int and 0 < duration <= 86400)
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


def confirmed_inputs(selection: object, body_bytes: int) -> list[dict]:
    _check(isinstance(selection, dict))
    _check(selection.keys() == {"frames", "confirmed", "duration", "point", "phase"})
    point, duration = selection["point"], selection["duration"]
    _check(type(point) is int and type(duration) is int and 0 <= point <= duration)
    times = selection["confirmed"]
    _check(isinstance(times, list) and 1 <= len(times) <= 3)
    _check(selection["phase"] in ("initial", "contrast"))
    if selection["phase"] == "initial":
        _check(all(type(t) is int and t < point for t in times))
    return replay_inputs(
        selection["frames"], confirmed=tuple(times), duration=duration, body_bytes=body_bytes
    )
