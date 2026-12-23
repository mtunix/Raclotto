"""Clean pictures: an uploaded picture without the parts of the file that are made for anything but the picture.

    picture = clean_jpeg(uploaded)      # NotAPicture for anything it doesn't know
    picture.content, picture.width, picture.height

A phone writes the place, the time, its own name and a small preview into every photo, in more ways than
can be listed. So only what a decoder needs is copied: the tables, the frame header and the scans. Every
application segment (EXIF, GPS, XMP, colour profiles) and comment goes, wherever it stands, and so does
whatever follows the end of the picture, where phones append videos. Of an application segment only one thing
is read, how the colours are stored, and where a decoder would guess that wrong it is said in a segment
made here.

That covers what cameras and apps write, not what someone hides on purpose: the numbers in the tables and
the data of the scans are copied without being decoded, so a message can be put there, or in the pixels.
Nor is it promised that what passes can be shown: a file may be well formed and still hold nonsense.

The bytes come from anyone, so it reads them once from front to back, and refuses what browsers don't draw.
"""

import re
from dataclasses import dataclass

_START, _END = 0xD8, 0xD9
# Baseline, extended and progressive: what browsers draw.
_FRAMES = frozenset({0xC0, 0xC1, 0xC2})
_HUFFMAN_TABLES, _QUANTIZATION_TABLES, _RESTART_INTERVAL, _SCAN = 0xC4, 0xDB, 0xDD, 0xDA
_LEFT_OUT = frozenset({*range(0xE0, 0xF0), 0xFE})
_JFIF, _ADOBE = 0xE0, 0xEE
_RGB_IDS = b"RGB"
# "Adobe", its version 100 and no flags; then how the colours are stored: 0 as RGB, 1 as YCbCr.
_ADOBE_SEGMENT = b"\xff\xee\x00\x0eAdobe\x00\x64\x00\x00\x00\x00"
# Inside a scan 0xFF is written as FF 00, and D0 to D7 restart the decoder; another marker ends it.
_SCAN_END = re.compile(rb"\xff[^\x00\xd0-\xd7\xff]")
# An encoder writes about ten; thousands in a small file would keep every viewer's browser busy.
MAX_SCANS = 100


class NotAPicture(Exception):
    """The bytes are no picture of this type, or one that isn't fully understood."""


@dataclass(frozen=True)
class CleanPicture:
    content: bytes
    width: int
    height: int


def clean_jpeg(content: bytes) -> CleanPicture:
    if content[:2] != bytes((0xFF, _START)):
        raise NotAPicture("It doesn't start like a JPEG")
    kept = [content[:2]]
    size: tuple[int, int] | None = None
    ids = b""
    colours = _Colours()
    scans = 0
    at = 2
    while True:
        marker, at = _marker(content, at)
        if marker == _END:
            break
        # The length counts its own two bytes.
        end = at + int.from_bytes(content[at : at + 2])
        if not at + 2 <= end <= len(content):
            raise NotAPicture("A segment has a wrong length")
        body = content[at + 2 : end]
        if marker in _LEFT_OUT:
            # Decoders have settled on the colours by the first scan.
            if scans == 0:
                colours.read(marker, body)
            at = end
            continue
        if marker in _FRAMES:
            if size is not None:
                raise NotAPicture("It has more than one frame")
            size, ids = _frame(body)
        elif marker == _SCAN:
            scans += 1
            if size is None or scans > MAX_SCANS:
                raise NotAPicture("It has a scan before its frame, or too many")
            if not body or not 1 <= body[0] <= len(ids) or len(body) != 4 + 2 * body[0]:
                raise NotAPicture("A scan's header is wrong")
            ending = _SCAN_END.search(content, end)
            if ending is None:
                raise NotAPicture("It is cut off")
            end = ending.start()
        elif not _is_table(marker, body):
            raise NotAPicture(f"It has an unknown or malformed segment {marker:02x}")
        kept.append(bytes((0xFF, marker)) + content[at:end])
        at = end
    if size is None or scans == 0:
        raise NotAPicture("It holds no picture")
    kept.append(bytes((0xFF, _END)))
    kept.insert(1, colours.segment(ids))
    return CleanPicture(b"".join(kept), *size)


class _Colours:
    """How a JPEG's three components are to be read, by the rules decoders share, which are libjpeg's."""

    def __init__(self) -> None:
        self._jfif = False
        self._adobe: int | None = None

    def read(self, marker: int, body: bytes) -> None:
        if marker == _JFIF and body[:5] == b"JFIF\0" and len(body) >= 14:
            self._jfif = True
        elif marker == _ADOBE and body[:5] == b"Adobe" and len(body) >= 12:
            self._adobe = body[11]

    def segment(self, ids: bytes) -> bytes:
        """What has to be said about them once the application segments are gone; mostly nothing."""
        if len(ids) != 3:
            return b""
        guess = ids == _RGB_IDS
        rgb = not self._jfif and (guess if self._adobe is None else self._adobe == 0)
        return b"" if rgb == guess else _ADOBE_SEGMENT + bytes([0 if rgb else 1])


def _marker(content: bytes, at: int) -> tuple[int, int]:
    """The marker at ``at`` and where it ends; any number of FF may come before it."""
    start = at
    while content[at : at + 1] == b"\xff":
        at += 1
    if at == start or at == len(content):
        raise NotAPicture("A marker is missing")
    return content[at], at + 1


def _frame(body: bytes) -> tuple[tuple[int, int], bytes]:
    """Its width and height, and its components' ids: one for grey, three for colours."""
    if len(body) < 6 or body[0] != 8 or body[5] not in (1, 3) or len(body) != 6 + 3 * body[5]:
        raise NotAPicture("The frame's header is wrong")
    height, width = int.from_bytes(body[1:3]), int.from_bytes(body[3:5])
    if not width or not height:
        raise NotAPicture("It has no size")
    return (width, height), body[6::3]


def _is_table(marker: int, body: bytes) -> bool:
    """Whether ``body`` is made of whole tables of the marker's kind, with nothing after them."""
    if marker == _RESTART_INTERVAL:
        return len(body) == 2
    if marker not in (_HUFFMAN_TABLES, _QUANTIZATION_TABLES):
        return False
    at = 0
    while at < len(body):
        kind, slot = body[at] >> 4, body[at] & 0x0F
        if kind > 1 or slot > 3:
            return False
        # 64 values of one or two bytes; or how many codes there are of each length, then a value for each.
        at += 1 + (64 * (kind + 1) if marker == _QUANTIZATION_TABLES else 16 + sum(body[at + 1 : at + 17]))
    return at == len(body) > 0
