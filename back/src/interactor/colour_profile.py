"""Colour profiles: an ICC profile made anew from the numbers that say how colours look.

    rebuilt(profile)      # None for one that can't be read, which a decoder ignores too

A phone's photo is in a wider colour space than a browser assumes, so without its profile it looks pale. But a
profile also names the device, its maker and the day it was made, and one made for a single monitor can hold a
serial number. So only the tags a decoder converts colours with are copied, each checked to be as long as its type
says, into a profile whose header and texts are written here. Which profiles a decoder accepts stays the same: a
broken tag is left out rather than mended, and the few header fields a decoder checks are copied. Two tags may be
the same bytes, as the curves of a display often are, but not overlap, or a small profile would become a large one.
"""

import struct
from collections.abc import Callable

_HEADER, _ENTRY = 128, 12
_SIGNATURE = slice(36, 40)
# Points of white, the primaries, the curves, and the tables of profiles that are more than three curves.
_TAGS = frozenset(
    {
        *(b"wtpt", b"chad", b"cicp"),
        *(b"rXYZ", b"gXYZ", b"bXYZ"),
        *(b"rTRC", b"gTRC", b"bTRC", b"kTRC"),
        *(b"A2B0", b"A2B1", b"A2B2"),
    }
)
_MAX_TAGS = 200
# A printer's takes about two million.
MAX_BYTES = 4_000_000
# What the texts written here add to a profile that had none.
_GROWTH = 256
# How many numbers a parametric curve of each kind has.
_CURVE_NUMBERS = (1, 3, 4, 5, 7)


def rebuilt(profile: bytes) -> bytes | None:
    if len(profile) < _HEADER + 4 or profile[_SIGNATURE] != b"acsp":
        return None
    size, count = int.from_bytes(profile[:4]), int.from_bytes(profile[_HEADER : _HEADER + 4])
    entries_end = _HEADER + 4 + count * _ENTRY
    if size > min(len(profile), MAX_BYTES) or count > _MAX_TAGS or entries_end > size:
        return None
    places: dict[bytes, tuple[int, int]] = {}
    for name, start, length in struct.iter_unpack(">4sII", profile[_HEADER + 4 : entries_end]):
        if start + length > size:
            return None
        if name in _TAGS:
            places.setdefault(name, (start, start + length))
    end = entries_end
    for start, tag_end in sorted(set(places.values())):
        if start < end:
            return None
        end = tag_end
    tags = {name: data for name, (start, tag_end) in places.items() if (data := _numbers(profile[start:tag_end]))}
    if not tags:
        return None
    anew = _profile(_header(profile), {**_texts(profile[8]), **tags})
    return anew if len(anew) <= min(size + _GROWTH, MAX_BYTES) else None


def _header(profile: bytes) -> bytes:
    """Version, class, colour spaces, intent and white, as they were; no date, maker, model or checksum."""
    header = bytearray(_HEADER)
    header[8:10] = profile[8:10]
    header[12:24] = profile[12:24]
    header[24:36] = struct.pack(">6H", 2000, 1, 1, 0, 0, 0)
    header[_SIGNATURE] = b"acsp"
    header[64:80] = profile[64:80]
    return bytes(header)


def _texts(version: int) -> dict[bytes, bytes]:
    """The name and the copyright line that every profile must have, in the form its version wants."""
    if version >= 4:
        text = "Colours".encode("utf-16-be")
        shown = b"mluc" + struct.pack(">4xII2s2sII", 1, 12, b"en", b"US", len(text), 28) + text
        return {b"desc": shown, b"cprt": shown}
    text = b"Colours\0"
    return {
        b"desc": b"desc" + struct.pack(">4xI", len(text)) + text + bytes(4 + 4 + 2 + 1 + 67),
        b"cprt": b"text" + bytes(4) + text,
    }


def _profile(header: bytes, tags: dict[bytes, bytes]) -> bytes:
    at = _HEADER + 4 + len(tags) * _ENTRY
    entries, data = [struct.pack(">I", len(tags))], b""
    placed: dict[bytes, int] = {}
    for name, tag in tags.items():
        # The three curves are mostly the same one.
        if tag not in placed:
            placed[tag] = at + len(data)
            data += tag + bytes(-len(tag) % 4)
        entries.append(struct.pack(">4sII", name, placed[tag], len(tag)))
    return struct.pack(">I", at + len(data)) + header[4:] + b"".join(entries) + data


def _numbers(tag: bytes) -> bytes | None:
    """The tag without what follows its numbers; None when it is too short or of a type that isn't for colours."""
    length = _LENGTHS.get(tag[:4])
    if length is None:
        return None
    try:
        needed = length(tag)
    except struct.error, IndexError:
        return None
    if needed is None or needed > len(tag):
        return None
    # The four bytes after the type are unused.
    return tag[:4] + bytes(4) + tag[8:needed]


def _curve(tag: bytes) -> int:
    (count,) = struct.unpack_from(">I", tag, 8)
    return 12 + 2 * int(count)


def _parametric_curve(tag: bytes) -> int | None:
    (kind,) = struct.unpack_from(">H", tag, 8)
    return 12 + 4 * _CURVE_NUMBERS[kind] if kind < len(_CURVE_NUMBERS) else None


def _table_of_bytes(tag: bytes) -> int:
    channels, out, points = tag[8], tag[9], tag[10]
    return 48 + 256 * channels + _corners(points, channels) * out + 256 * out


def _table_of_words(tag: bytes) -> int:
    channels, out, points = tag[8], tag[9], tag[10]
    before, after = struct.unpack_from(">HH", tag, 48)
    return 52 + 2 * int(before * channels + _corners(points, channels) * out + after * out)


def _corners(points: int, channels: int) -> int:
    # More channels than any picture has would be a number too long to compute with.
    return int(points ** min(channels, 16))


_LENGTHS: dict[bytes, Callable[[bytes], int | None]] = {
    b"XYZ ": lambda _: 20,
    b"sf32": lambda _: 44,
    b"cicp": lambda _: 12,
    b"curv": _curve,
    b"para": _parametric_curve,
    b"mft1": _table_of_bytes,
    b"mft2": _table_of_words,
    # Curves, a matrix and a table that point to each other: taken whole.
    b"mAB ": len,
}
