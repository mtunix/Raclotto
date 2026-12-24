"""Small pictures for tests, and the parts to build one with that carries what a camera writes."""

import base64
import struct
import zlib

GPS = b"GPSLatitude 47.3769"


def segment(marker: int, body: bytes) -> bytes:
    return bytes((0xFF, marker)) + (len(body) + 2).to_bytes(2) + body


def chunk(name: bytes, body: bytes) -> bytes:
    return struct.pack(">I", len(body)) + name + body + struct.pack(">I", zlib.crc32(name + body))


def png(*before_data: bytes, after_data: bytes = b"", colour: int = 200) -> bytes:
    """One grey pixel."""
    header = chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 0, 0, 0, 0))
    data = chunk(b"IDAT", zlib.compress(bytes((0, colour))))
    return b"\x89PNG\r\n\x1a\n" + header + b"".join(before_data) + data + after_data + chunk(b"IEND", b"")


def webp(*chunks: tuple[bytes, bytes]) -> bytes:
    body = b"WEBP" + b"".join(webp_chunk(*each) for each in chunks)
    return b"RIFF" + struct.pack("<I", len(body)) + body


def webp_chunk(name: bytes, body: bytes) -> bytes:
    return name + struct.pack("<I", len(body)) + body + bytes(len(body) % 2)


def exif(orientation: int, order: str = ">") -> bytes:
    """What a camera writes: its maker, then how the picture is turned, then the place."""
    entries = struct.pack(order + "HHII", 0x010F, 2, len(GPS), 38)
    entries += struct.pack(order + "HHIHH", 0x0112, 3, 1, orientation, 0)
    return (b"MM\0*" if order == ">" else b"II*\0") + struct.pack(order + "IH", 8, 2) + entries + bytes(4) + GPS


def turned(orientation: int) -> bytes:
    """All that may be left of `exif(orientation)`."""
    return struct.pack(">2sHIHHHIHHI", b"MM", 42, 8, 1, 0x0112, 3, 1, orientation, 0, 0)


def data_url(content: bytes, mime_type: str = "image/png") -> str:
    return f"data:{mime_type};base64,{base64.b64encode(content).decode()}"


PICTURE = data_url(png())
