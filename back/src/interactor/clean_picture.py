"""Clean pictures: an uploaded picture without the parts of the file that are made for anything but the picture.

    picture = clean_picture(uploaded)   # a JPEG, PNG or WebP; NotAPicture for anything it doesn't know
    picture = clean_jpeg(uploaded)      # only a JPEG a browser has drawn anew, upright and in sRGB: a pan's photo
    picture.content, picture.mime_type, picture.width, picture.height

A phone writes the place, the time, its own name and a small preview into every photo, in more ways than
can be listed. So only what a decoder needs is copied, and everything else goes, wherever it stands: a JPEG's
application segments and comments, the texts and times of a PNG, the EXIF and XMP of a WebP, and whatever
follows the end of the picture, where phones append videos. Animations keep their frames.

Two things a decoder needs stand among the metadata, and are read there and written anew, unless a browser has
drawn the picture anew and so applied them:
- how the picture is turned: one number from 2 to 8, in an EXIF block that holds nothing else;
- what its colours mean: the numbers of its colour profile (`colour_profile.py`), and for a JPEG whether it stores
  RGB, where a decoder would guess that wrong.
Where there are several of either, or broken ones, it goes by the same one as Chrome, or by none as Chrome does.

A picture whose data stops early is completed with the end marker, since browsers show what there is of it. What is
missing may look different then: Chrome leaves it transparent in a JPEG without the marker and draws it grey in one
with it. Only where a segment or a chunk is cut off, it is refused: what is in it can't be told then.

That covers what cameras and apps write, not what someone hides on purpose: the numbers in the tables and
the compressed data are copied without being decoded, so a message can be put there, or in the pixels.
Whatever is appended to a JPEG without an end marker stays too, unless it holds a marker: it reads like more data.
Nor is it promised that what passes can be shown: a file may be well formed and still hold nonsense.

The bytes come from anyone, so it reads them once from front to back, and refuses what browsers don't draw.
"""

import re
import struct
import zlib
from dataclasses import dataclass

from back.src.interactor import colour_profile

_START, _END = 0xD8, 0xD9
# Baseline, extended and progressive: what browsers draw.
_FRAMES = frozenset({0xC0, 0xC1, 0xC2})
_HUFFMAN_TABLES, _QUANTIZATION_TABLES, _RESTART_INTERVAL, _SCAN = 0xC4, 0xDB, 0xDD, 0xDA
_LEFT_OUT = frozenset({*range(0xE0, 0xF0), 0xFE})
_JFIF, _EXIF, _PROFILE, _ADOBE = 0xE0, 0xE1, 0xE2, 0xEE
_EXIF_NAME, _PROFILE_NAME = b"Exif\0\0", b"ICC_PROFILE\0"
_FILL = re.compile(rb"\xff+")
# What fits into a segment beside the profile's name, number and count.
_PROFILE_PART = 0xFFFF - 2 - len(_PROFILE_NAME) - 2
_RGB_IDS = b"RGB"
# "Adobe", its version 100 and no flags; then how the colours are stored: 0 as RGB or CMYK, 1 as YCbCr, 2 as YCCK.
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
    mime_type: str
    width: int
    height: int


def clean_picture(content: bytes) -> CleanPicture:
    """What it is told by its first bytes, as browsers do, whatever type it was sent as."""
    if content.startswith(_PNG_START):
        return clean_png(content)
    if content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return clean_webp(content)
    if content.startswith(b"\xff\xd8"):
        return clean_jpeg(content, drawn_anew=False)
    raise NotAPicture("It is no JPEG, PNG or WebP")


def clean_jpeg(content: bytes, *, drawn_anew: bool = True) -> CleanPicture:
    if content[:2] != bytes((0xFF, _START)):
        raise NotAPicture("It doesn't start like a JPEG")
    kept = [content[:2]]
    size: tuple[int, int] | None = None
    ids = b""
    said = _ApplicationSegments()
    scans = 0
    at = 2
    # A file may stop between two scans.
    while scans == 0 or at < len(content):
        marker, at = _marker(content, at)
        if marker == _END:
            break
        # The length counts its own two bytes.
        end = at + int.from_bytes(content[at : at + 2])
        if not at + 2 <= end <= len(content):
            raise NotAPicture("A segment has a wrong length")
        body = content[at + 2 : end]
        if marker in _LEFT_OUT:
            # Decoders read them up to the first scan.
            if scans == 0:
                said.read(marker, body)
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
            end = ending.start() if ending is not None else len(content)
        elif not _is_table(marker, body):
            raise NotAPicture(f"It has an unknown or malformed segment {marker:02x}")
        kept.append(bytes((0xFF, marker)) + content[at:end])
        at = end
    if size is None or scans == 0:
        raise NotAPicture("It holds no picture")
    kept.append(bytes((0xFF, _END)))
    if drawn_anew and len(ids) == 4:
        raise NotAPicture("It is made for print")
    kept.insert(1, said.colours(ids) if drawn_anew else said.anew(ids))
    return CleanPicture(b"".join(kept), "image/jpeg", *size)


class _ApplicationSegments:
    """What a JPEG's application segments say that a decoder goes by."""

    def __init__(self) -> None:
        self._jfif = False
        self._adobe: int | None = None
        self._orientation: bytes | None = None
        self._profile: dict[int, bytes] = {}
        self._profile_parts: int | None = None

    def read(self, marker: int, body: bytes) -> None:
        if marker == _JFIF and body[:5] == b"JFIF\0" and len(body) >= 14:
            self._jfif = True
        elif marker == _ADOBE and body[:5] == b"Adobe" and len(body) >= 12:
            self._adobe = body[11]
        # Decoders don't look at the name's last byte, and pass over a block with nothing in it.
        elif marker == _EXIF and body.startswith(_EXIF_NAME[:5]) and len(body) > len(_EXIF_NAME):
            if self._orientation is None:
                self._orientation = _orientation(body[len(_EXIF_NAME) :])
        elif marker == _PROFILE and body.startswith(_PROFILE_NAME) and len(body) > len(_PROFILE_NAME) + 2:
            number, count = body[len(_PROFILE_NAME) : len(_PROFILE_NAME) + 2]
            self._read_profile(number, count, body[len(_PROFILE_NAME) + 2 :])

    def _read_profile(self, number: int, count: int, part: bytes) -> None:
        """Long ones come in numbered parts. The first whole one counts; a part that doesn't fit ends the search."""
        if self._profile_parts is None:
            self._profile_parts = count
        if len(self._profile) == self._profile_parts:
            return
        if count != self._profile_parts or not 1 <= number <= count or number in self._profile:
            self._profile, self._profile_parts = {}, 0
            return
        self._profile[number] = part

    def anew(self, ids: bytes) -> bytes:
        """The segments that say the same, for a frame whose components have these ids; mostly none."""
        turned = _segment(_EXIF, _EXIF_NAME + self._orientation) if self._orientation else b""
        return turned + self._profile_segments() + self.colours(ids)

    def _profile_segments(self) -> bytes:
        if len(self._profile) != self._profile_parts:
            return b""
        profile = colour_profile.rebuilt(b"".join(self._profile[number] for number in sorted(self._profile))) or b""
        starts = range(0, len(profile), _PROFILE_PART)
        return b"".join(
            _segment(_PROFILE, _PROFILE_NAME + bytes((number, len(starts))) + profile[start : start + _PROFILE_PART])
            for number, start in enumerate(starts, 1)
        )

    def colours(self, ids: bytes) -> bytes:
        """How the components are stored, by the rules decoders share, which are libjpeg's."""
        if len(ids) == 4:
            # Its mere presence tells some decoders that the values are inverted.
            return b"" if self._adobe is None else _ADOBE_SEGMENT + bytes([0 if self._adobe == 0 else 2])
        if len(ids) != 3:
            return b""
        guess = ids == _RGB_IDS
        rgb = not self._jfif and (guess if self._adobe is None else self._adobe == 0)
        return b"" if rgb == guess else _ADOBE_SEGMENT + bytes([0 if rgb else 1])


def _segment(marker: int, body: bytes) -> bytes:
    return bytes((0xFF, marker)) + (len(body) + 2).to_bytes(2) + body


def _marker(content: bytes, at: int) -> tuple[int, int]:
    """The marker at ``at`` and where it ends; any number of FF may come before it."""
    fill = _FILL.match(content, at)
    if fill is None or fill.end() == len(content):
        raise NotAPicture("A marker is missing")
    return content[fill.end()], fill.end() + 1


def _frame(body: bytes) -> tuple[tuple[int, int], bytes]:
    """Its width and height, and its components' ids: one for grey, three for colours, four for print."""
    if len(body) < 6 or body[0] != 8 or body[5] not in (1, 3, 4) or len(body) != 6 + 3 * body[5]:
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


_PNG_START = b"\x89PNG\r\n\x1a\n"
_PNG_END = b"\0\0\0\0IEND\xaeB`\x82"
# The chunks that are copied, and how long each may be: colours, transparency, and an animation's frames.
_PNG_CHUNKS = {
    b"PLTE": range(3, 769, 3),
    b"IDAT": range(2**31),
    b"tRNS": range(1, 257),
    b"gAMA": range(4, 5),
    b"cHRM": range(32, 33),
    b"sRGB": range(1, 2),
    b"cICP": range(4, 5),
    b"acTL": range(8, 9),
    b"fcTL": range(26, 27),
    b"fdAT": range(4, 2**31),
}
# The depths each kind of colour comes in.
_PNG_DEPTHS = {0: (1, 2, 4, 8, 16), 2: (8, 16), 3: (1, 2, 4, 8), 4: (8, 16), 6: (8, 16)}


def clean_png(content: bytes) -> CleanPicture:
    if not content.startswith(_PNG_START):
        raise NotAPicture("It doesn't start like a PNG")
    kept = [_PNG_START]
    size: tuple[int, int] | None = None
    seen: set[bytes] = set()
    at = len(_PNG_START)
    # The end may be missing, or cut off.
    while len(content) - at >= len(_PNG_END) or not _PNG_END.startswith(content[at:]):
        length, name = int.from_bytes(content[at : at + 4]), content[at + 4 : at + 8]
        if name == b"IEND":
            break
        end = at + 8 + length + 4
        if end > len(content):
            raise NotAPicture("It is cut off")
        body = content[at + 8 : end - 4]
        whole = zlib.crc32(body, zlib.crc32(name)) == int.from_bytes(content[end - 4 : end])
        at = end
        # In capitals: a decoder can't do without it.
        needed = name[:1].isupper()
        if needed and not whole:
            raise NotAPicture("A chunk is damaged")
        if (size is None) != (name == b"IHDR"):
            raise NotAPicture("Its header isn't where it belongs")
        if name == b"IHDR":
            size = _png_size(body)
        elif name in _PNG_CHUNKS and len(body) in _PNG_CHUNKS[name]:
            pass
        elif needed:
            raise NotAPicture("It has an unknown or malformed chunk")
        # Of these the first counts, whatever is in it.
        elif name == b"iCCP" and whole and seen.isdisjoint({b"iCCP", b"PLTE", b"IDAT"}):
            body = _png_profile(body)
        elif name == b"eXIf" and whole and name not in seen:
            body = _orientation(body)
        else:
            body = b""
        # Decoders pass over a damaged chunk they can do without.
        if whole:
            seen.add(name)
            if body:
                kept.append(_chunk(name, body))
    if size is None or b"IDAT" not in seen:
        raise NotAPicture("It holds no picture")
    kept.append(_PNG_END)
    return CleanPicture(b"".join(kept), "image/png", *size)


def _chunk(name: bytes, body: bytes) -> bytes:
    return len(body).to_bytes(4) + name + body + zlib.crc32(body, zlib.crc32(name)).to_bytes(4)


def _png_size(header: bytes) -> tuple[int, int]:
    if len(header) != 13:
        raise NotAPicture("Its header is wrong")
    width, height, depth, colour, compression, filtering, interlace = struct.unpack(">IIBBBBB", header)
    known = depth in _PNG_DEPTHS.get(colour, ()) and (compression, filtering) == (0, 0) and interlace in (0, 1)
    if not known or not 0 < width < 2**31 or not 0 < height < 2**31:
        raise NotAPicture("Its header is wrong")
    return width, height


def _png_profile(body: bytes) -> bytes:
    """Its name, a zero for how it is compressed, and the profile; empty when a decoder can't use it."""
    name, _, rest = body.partition(b"\0")
    if not 1 <= len(name) <= 79 or rest[:1] != b"\0":
        return b""
    unpacking = zlib.decompressobj()
    try:
        # A small one could unpack to gigabytes.
        unpacked = unpacking.decompress(rest[1:], colour_profile.MAX_BYTES + 1)
    except zlib.error:
        return b""
    profile = colour_profile.rebuilt(unpacked) if unpacking.eof else None
    return b"Colours\0\0" + zlib.compress(profile) if profile else b""


# The features an extended WebP announces; a decoder reads a chunk only if its feature is.
_HAS_PROFILE, _HAS_ALPHA, _HAS_EXIF, _HAS_ANIMATION = 0x20, 0x10, 0x08, 0x02
_WEBP_PICTURES = frozenset({b"VP8 ", b"VP8L"})


def clean_webp(content: bytes) -> CleanPicture:
    # The length counts from after itself.
    end = 8 + int.from_bytes(content[4:8], "little")
    if content[:4] != b"RIFF" or content[8:12] != b"WEBP" or end > len(content):
        raise NotAPicture("It doesn't start like a WebP, or it is cut off")
    chunks = _webp_chunks(content[12:end])
    if chunks and chunks[0][0] in _WEBP_PICTURES:
        name, body = chunks[0]
        return _webp([(name, body)], _webp_size(name, body))
    if not chunks or chunks[0][0] != b"VP8X" or len(chunks[0][1]) != 10:
        raise NotAPicture("It holds no picture")
    head = chunks[0][1]
    features = head[0]
    size = 1 + int.from_bytes(head[4:7], "little"), 1 + int.from_bytes(head[7:10], "little")
    kept: list[tuple[bytes, bytes]] = []
    seen: set[bytes] = set()
    for name, body in chunks[1:]:
        # Of these the first counts, whatever is in it.
        if name in (b"ICCP", b"EXIF"):
            if name not in seen and name == b"ICCP" and features & _HAS_PROFILE:
                kept.append((name, colour_profile.rebuilt(body) or b""))
            elif name not in seen and name == b"EXIF" and features & _HAS_EXIF:
                kept.append((name, _orientation(body.removeprefix(_EXIF_NAME))))
            seen.add(name)
        elif name == b"ANIM" and features & _HAS_ANIMATION and len(body) >= 6:
            kept.append((name, body[:6]))
        elif name == b"ANMF" and features & _HAS_ANIMATION:
            kept.append((name, _webp_frame(body)))
        elif name in _WEBP_PICTURES:
            _webp_size(name, body)
            kept.append((name, body))
        elif name == b"ALPH":
            kept.append((name, body))
    kept = [(name, body) for name, body in kept if body]
    names = {name for name, _ in kept}
    if names.isdisjoint({*_WEBP_PICTURES, b"ANMF"}):
        raise NotAPicture("It holds no picture")
    features &= _HAS_ALPHA | _HAS_ANIMATION
    features |= (_HAS_PROFILE if b"ICCP" in names else 0) | (_HAS_EXIF if b"EXIF" in names else 0)
    return _webp([(b"VP8X", bytes((features, 0, 0, 0)) + head[4:]), *kept], size)


def _webp(chunks: list[tuple[bytes, bytes]], size: tuple[int, int]) -> CleanPicture:
    body = b"WEBP" + b"".join(_webp_chunk(name, body) for name, body in chunks)
    return CleanPicture(b"RIFF" + len(body).to_bytes(4, "little") + body, "image/webp", *size)


def _webp_chunk(name: bytes, body: bytes) -> bytes:
    # Each begins at an even place.
    return name + len(body).to_bytes(4, "little") + body + bytes(len(body) % 2)


def _webp_chunks(content: bytes) -> list[tuple[bytes, bytes]]:
    chunks = []
    at = 0
    while at < len(content):
        start = at + 8
        end = start + int.from_bytes(content[at + 4 : start], "little")
        if start > len(content) or end > len(content):
            raise NotAPicture("A chunk has a wrong length")
        chunks.append((content[at : at + 4], content[start:end]))
        at = end + (end - start) % 2
    return chunks


def _webp_frame(frame: bytes) -> bytes:
    """An animation's frame: its place, size and time, then a picture of its own."""
    parts = [
        _webp_chunk(name, body)
        for name, body in _webp_chunks(frame[16:])
        if name == b"ALPH" or (name in _WEBP_PICTURES and _webp_size(name, body))
    ]
    if len(frame) < 16 or not parts:
        raise NotAPicture("A frame holds no picture")
    return frame[:16] + b"".join(parts)


def _webp_size(name: bytes, picture: bytes) -> tuple[int, int]:
    if name == b"VP8L" and len(picture) > 5 and picture[0] == 0x2F:
        bits = int.from_bytes(picture[1:5], "little")
        return 1 + (bits & 0x3FFF), 1 + (bits >> 14 & 0x3FFF)
    if name == b"VP8 " and len(picture) > 10 and picture[3:6] == b"\x9d\x01\x2a":
        width, height = struct.unpack_from("<HH", picture, 6)
        return width & 0x3FFF, height & 0x3FFF
    raise NotAPicture("A picture in it doesn't start like one")


_ORIENTATION, _SHORT = 0x0112, 3


def _orientation(exif: bytes) -> bytes:
    """An EXIF block that says how the picture in ``exif`` is turned and nothing else; empty when it isn't."""
    order = {b"II*\0": "<", b"MM\0*": ">"}.get(exif[:4])
    if order is None or len(exif) < 8:
        return b""
    (directory,) = struct.unpack_from(f"{order}I", exif, 4)
    if directory + 2 > len(exif):
        return b""
    (count,) = struct.unpack_from(f"{order}H", exif, directory)
    for at in range(directory + 2, min(directory + 2 + 12 * count, len(exif) - 11), 12):
        tag, kind, amount, turn = struct.unpack_from(f"{order}HHIH", exif, at)
        # Decoders go by the first that makes sense.
        if (tag, kind, amount) == (_ORIENTATION, _SHORT, 1) and 1 <= turn <= 8:
            if turn == 1:
                return b""
            return struct.pack(">2sHIHHHIHHI", b"MM", 42, 8, 1, _ORIENTATION, _SHORT, 1, turn, 0, 0)
    return b""
