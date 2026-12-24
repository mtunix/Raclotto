import base64
import random
import struct
import time
import tracemalloc
import unittest
import zlib

from back.src.interactor.clean_picture import MAX_SCANS, NotAPicture, clean_jpeg, clean_picture
from back.src.interactor.colour_profile import rebuilt
from back.test.pictures import chunk, exif, png, segment, turned, webp, webp_chunk
from back.test.unit.interactor.test_colour_profile import profile

START, END = b"\xff\xd8", b"\xff\xd9"
QUANTIZATION = segment(0xDB, b"\x00" + bytes(range(64)))
HUFFMAN = segment(0xC4, b"\x00" + bytes([0, 1]) + bytes(14) + b"\x07")
RESTARTS = segment(0xDD, b"\x00\x04")


def frame(width: int = 16, height: int = 8, marker: int = 0xC0, components: int = 1, ids: bytes = b"\1\2\3\4") -> bytes:
    parts = b"".join(bytes((ids[i], 0x11, 0)) for i in range(components))
    return segment(marker, b"\x08" + height.to_bytes(2) + width.to_bytes(2) + bytes([components]) + parts)


def scan(data: bytes = b"\x12\x34", components: int = 1) -> bytes:
    parts = b"".join(bytes((i + 1, 0)) for i in range(components))
    return segment(0xDA, bytes([components]) + parts + b"\x00\x3f\x00") + data


GPS = b"Exif\x00\x00MM\x00*GPSLatitude 47.3769"
EXIF = segment(0xE1, GPS)
METADATA = {
    "EXIF with the place": EXIF,
    "XMP": segment(0xE1, b"http://ns.adobe.com/xap/1.0/\x00<x exif:GPSLatitude='47'/>"),
    "a colour profile": segment(0xE2, b"ICC_PROFILE\x00\x01\x01GPS"),
    "a maker's own segment": segment(0xEF, b"GPS"),
    "a comment": segment(0xFE, b"GPS 47.3769"),
    "an empty segment": segment(0xE5, b""),
    "a marker inside metadata": segment(0xE1, b"GPS" + END + START + b"\xff\xda"),
}
PLAIN = START + QUANTIZATION + frame() + HUFFMAN + scan() + END
PROGRESSIVE = [QUANTIZATION, frame(marker=0xC2, components=3), HUFFMAN, scan(components=3), HUFFMAN, scan(), scan()]

# 24 x 16 pixels as cjpeg writes them progressively: JFIF first, then ten scans with tables between them.
REAL_PROGRESSIVE = base64.b64decode(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYV"
    "pQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wgARCAAQ"
    "ABgDASIAAhEBAxEB/8QAGAAAAgMAAAAAAAAAAAAAAAAAAAMCBAX/xAAWAQEBAQAAAAAAAAAAAAAAAAAEAQL/2gAMAwEAAhADEAAAAcsVJqWlc1"
    "f/xAAYEAEAAwEAAAAAAAAAAAAAAAAAARESAv/aAAgBAQABBQK1o6apqEv/xAAYEQACAwAAAAAAAAAAAAAAAAAAAQIEFP/aAAgBAwEBPwHURvM/"
    "/8QAFxEBAQEBAAAAAAAAAAAAAAAAAQAEYf/aAAgBAgEBPwEycnAN/8QAFBABAAAAAAAAAAAAAAAAAAAAIP/aAAgBAQAGPwJf/8QAGRAAAwEBAQ"
    "AAAAAAAAAAAAAAAAERITFR/9oACAEBAAE/IbQyjjRoPwg2Wn//2gAMAwEAAgADAAAAEC/f/8QAFxEBAQEBAAAAAAAAAAAAAAAAAQARIf/aAAgB"
    "AwEBPxDaJsA7f//EABYRAQEBAAAAAAAAAAAAAAAAAAEhAP/aAAgBAgEBPxCqGUSb/8QAHBABAAIDAAMAAAAAAAAAAAAAAQARIUFxYYGR/9oACA"
    "EBAAE/ECghefsd96ZzquwtKCNniVqyGyIZTc//2Q=="
)
JFIF_LENGTH = 18


class CleanJpegTest(unittest.TestCase):
    def test_a_picture_without_metadata_stays_byte_for_byte(self):
        picture = clean_jpeg(PLAIN)

        self.assertEqual((picture.content, picture.width, picture.height), (PLAIN, 16, 8))

    def test_metadata_goes_wherever_it_stands(self):
        clean = START + b"".join(PROGRESSIVE) + END
        for name, metadata in METADATA.items():
            for before in range(len(PROGRESSIVE) + 1):
                with self.subTest(name, before=before):
                    dirty = START + b"".join([*PROGRESSIVE[:before], metadata, *PROGRESSIVE[before:]]) + END
                    self.assertEqual(clean_jpeg(dirty).content, clean)

    def test_how_the_colours_are_stored_stays_said(self):
        """By libjpeg's rules: JFIF means YCbCr, then Adobe's word counts, then components called R, G and B."""
        jfif = segment(0xE0, b"JFIF\0\1\1" + bytes(7))

        def adobe(transform: int, extra: bytes = b"") -> bytes:
            return segment(0xEE, b"Adobe\0\x65GPS!" + bytes([transform]) + extra)

        def said(transform: int) -> bytes:
            return segment(0xEE, b"Adobe\0\x64\0\0\0\0" + bytes([transform]))

        cases: list[tuple[str, bytes, bytes, bytes]] = [
            ("nothing said", b"", b"\1\2\3", b""),
            ("RGB", adobe(0), b"\1\2\3", said(0)),
            ("RGB with text", adobe(0, GPS), b"\1\2\3", said(0)),
            ("RGB after YCbCr", adobe(1) + adobe(0), b"\1\2\3", said(0)),
            ("YCbCr", adobe(1), b"\1\2\3", b""),
            ("unknown", adobe(9), b"\1\2\3", b""),
            ("too short to count", segment(0xEE, b"Adobe\0\x64\0\0\0\0"), b"\1\2\3", b""),
            ("RGB by name", b"", b"RGB", b""),
            ("RGB by name and word", adobe(0), b"RGB", b""),
            ("YCbCr though named RGB", adobe(1), b"RGB", said(1)),
            ("JFIF", jfif, b"\1\2\3", b""),
            ("JFIF though named RGB", jfif, b"RGB", said(1)),
            ("JFIF against Adobe", jfif + adobe(0), b"\1\2\3", b""),
        ]
        for name, before, ids, expected in cases:
            with self.subTest(name):
                rest = frame(components=3, ids=ids) + HUFFMAN + scan(components=3)
                late = rest + adobe(0) + jfif + scan()
                clean = START + expected + rest + scan() + END

                self.assertEqual(clean_jpeg(START + before + late + END).content, clean)
                self.assertEqual(clean_jpeg(clean).content, clean)

    def test_grey_needs_no_word_about_colours(self):
        self.assertEqual(clean_jpeg(START + segment(0xEE, b"Adobe\0\x64" + bytes(5)) + PLAIN[2:]).content, PLAIN)

    def test_whatever_follows_the_picture_goes(self):
        for name, rest in (("a video", b"\x00\x00\x00\x18ftypmp42GPS"), ("another picture", START + EXIF + PLAIN[2:])):
            with self.subTest(name):
                self.assertEqual(clean_jpeg(PLAIN + rest).content, PLAIN)

    def test_escaped_bytes_and_restarts_belong_to_the_scan(self):
        data = b"\x01\xff\x00\xe1\xff\xd0\x02\xff\x00\xff\xd7\xff\x00"
        whole = START + QUANTIZATION + frame() + HUFFMAN + RESTARTS + scan(data) + END

        self.assertEqual(clean_jpeg(whole).content, whole)

    def test_a_real_progressive_picture_keeps_all_its_scans(self):
        clean = START + REAL_PROGRESSIVE[len(START) + JFIF_LENGTH :]
        dirty = REAL_PROGRESSIVE.replace(b"\xff\xda", EXIF + b"\xff\xda")

        self.assertEqual(clean.count(b"\xff\xda"), 10)
        for name, content in (("as written", REAL_PROGRESSIVE), ("metadata before every scan", dirty)):
            with self.subTest(name):
                picture = clean_jpeg(content)
                self.assertEqual((picture.content, picture.width, picture.height), (clean, 24, 16))

    def test_extra_ff_before_a_marker_hide_nothing(self):
        dirty = PLAIN.replace(HUFFMAN, b"\xff\xff" + EXIF + b"\xff" + HUFFMAN).replace(END, b"\xff\xff" + EXIF + END)

        picture = clean_jpeg(dirty)

        self.assertNotIn(b"GPS", picture.content)
        self.assertEqual(clean_jpeg(picture.content).content, picture.content)

    def test_the_size_is_the_frames(self):
        picture = clean_jpeg(PLAIN.replace(frame(), frame(65535, 40000)))

        self.assertEqual((picture.width, picture.height), (65535, 40000))

    def test_what_it_does_not_understand_is_refused(self):
        def with_segment(extra: bytes) -> bytes:
            return PLAIN.replace(HUFFMAN, HUFFMAN + extra)

        cases = {
            "nothing": b"",
            "a start alone": START,
            "a PNG": b"\x89PNG\r\n\x1a\n" + bytes(40),
            "a HEIC": b"\x00\x00\x00\x18ftypheic" + bytes(40),
            "no frame and no scan": START + QUANTIZATION + END,
            "no scan": START + frame() + END,
            "a scan before the frame": START + scan() + frame() + END,
            "two frames": with_segment(frame(9000, 9000)),
            "no height": PLAIN.replace(frame(), frame(height=0)),
            "a height told after the scan": PLAIN.replace(END, segment(0xDC, b"\x00\x08") + END),
            "a lossless frame": PLAIN.replace(frame(), frame(marker=0xC3)),
            "an arithmetic frame": PLAIN.replace(frame(), frame(marker=0xC9)),
            "four components": PLAIN.replace(frame(), frame(components=4)).replace(scan(), scan(components=4)),
            "two components": PLAIN.replace(frame(), frame(components=2)),
            "a frame longer than its components": PLAIN.replace(frame(), segment(0xC0, frame()[4:] + b"GPS")),
            "a scan header longer than its components": PLAIN.replace(
                scan(), segment(0xDA, b"\x01\x01\x00\x00\x3f\x00GPS")
            ),
            "a scan of more components than the frame": PLAIN.replace(scan(), scan(components=2)),
            "text after a quantization table": with_segment(segment(0xDB, b"\x00" + bytes(64) + b"GPS")),
            "text as a quantization table": with_segment(segment(0xDB, b"GPS 47.3769")),
            "text after a huffman table": with_segment(segment(0xC4, HUFFMAN[4:] + b"GPS")),
            "an empty table": with_segment(segment(0xDB, b"")),
            "a long restart interval": with_segment(segment(0xDD, b"\x00\x04GPS")),
            "an unknown marker": with_segment(segment(0x02, b"GPS")),
            "a second start": with_segment(START),
            "a restart outside a scan": with_segment(b"\xff\xd0"),
            "stray bytes between segments": with_segment(b"GPS"),
            "a length of zero": with_segment(b"\xff\xe1\x00\x00"),
            "a length of one": with_segment(b"\xff\xe1\x00\x01"),
            "a length past the end": START + b"\xff\xe1\xff\xff" + PLAIN[2:],
            "too many scans": START + frame() + scan() * (MAX_SCANS + 1) + END,
        }
        for name, content in cases.items():
            with self.subTest(name), self.assertRaises(NotAPicture):
                clean_jpeg(content)

    def test_a_picture_cut_off_in_or_after_a_scan_is_completed_and_anywhere_else_refused(self):
        parts = [START + EXIF, *PROGRESSIVE]
        whole = b"".join(parts) + END
        shown = {len(whole) - 1, len(whole) - 2}
        at = 0
        for part in parts:
            if part[:2] == b"\xff\xda":
                # Its last two bytes are data; then the FF of the next marker, which could be data as well.
                shown |= {at + len(part) - 2, at + len(part) - 1, at + len(part), at + len(part) + 1}
            elif shown and part == HUFFMAN and at + len(part) - 1 > min(shown):
                shown.add(at + len(part))
            at += len(part)
        for length in range(len(whole)):
            with self.subTest(length=length):
                if length in shown:
                    kept = whole[:length].replace(EXIF, b"") + END
                    self.assertEqual(clean_jpeg(whole[:length]).content, kept)
                else:
                    with self.assertRaises(NotAPicture):
                        clean_jpeg(whole[:length])

    def test_metadata_in_a_picture_cut_off_goes(self):
        for name, metadata in METADATA.items():
            with self.subTest(name):
                stopped = PLAIN.removesuffix(END)
                self.assertEqual(clean_jpeg(stopped + metadata).content, PLAIN)
                self.assertEqual(clean_jpeg(stopped + metadata + scan()).content, stopped + scan() + END)
                if len(metadata) > 4:
                    with self.assertRaises(NotAPicture):
                        clean_jpeg(stopped + metadata[:-1])

    def test_a_hostile_file_takes_no_longer_than_its_size_allows(self):
        size = 2_000_000
        cases = {
            "nothing but FF": START + b"\xff" * size,
            "FF in a scan": START + frame() + scan(b"\xff" * size + b"\x01"),
            "FF in a scan, then escaped": START + frame() + scan(b"\xff" * size + b"\x00") + b"\xff\x01",
            "empty segments": START + segment(0xE1, b"") * (size // 4),
            "tiny tables": START + segment(0xDD, b"\x00\x01") * (size // 6),
            "tables in one segment": START + segment(0xC4, (b"\x00" + bytes(16)) * 3800) * (size // 64_600),
            "scans": START + frame() + scan(b"") * (size // 12),
        }
        for name, content in cases.items():
            with self.subTest(name):
                began = time.process_time()
                with self.assertRaises(NotAPicture):
                    clean_jpeg(content)
                self.assertLess(time.process_time() - began, 5)


def exif_segment(*block: object) -> bytes:
    return segment(0xE1, b"Exif\0\0" + exif(*block))  # type: ignore[arg-type]  # as exif takes them


def profile_segments(content: bytes, *numbers: tuple[int, int]) -> bytes:
    """The profile in as many parts as there are (number, count) pairs."""
    size = -(-len(content) // len(numbers))
    return b"".join(
        segment(0xE2, b"ICC_PROFILE\0" + bytes(number) + content[i * size : (i + 1) * size])
        for i, number in enumerate(numbers)
    )


class WhatAJpegKeepsTest(unittest.TestCase):
    def test_a_pans_photo_keeps_neither_as_a_browser_has_drawn_it_anew(self):
        said = exif_segment(6) + profile_segments(profile(b"GPS"), (1, 1))

        self.assertEqual(clean_jpeg(PLAIN.replace(START, START + said, 1)).content, PLAIN)

    def test_how_it_is_turned_stays_and_nothing_else_of_the_camera(self):
        for order in "<>":
            for turn in range(2, 9):
                with self.subTest(order=order, turn=turn):
                    picture = clean_picture(PLAIN.replace(START, START + exif_segment(turn, order), 1))

                    said = segment(0xE1, b"Exif\0\0" + turned(turn))
                    self.assertEqual(picture.content, PLAIN.replace(START, START + said, 1))

    def test_upright_or_nonsense_says_nothing(self):
        for turn in (0, 1, 9, 0x0600):
            with self.subTest(turn):
                self.assertEqual(clean_picture(PLAIN.replace(START, START + exif_segment(turn), 1)).content, PLAIN)

    def test_the_first_word_before_the_scan_counts(self):
        twice = PLAIN.replace(START, START + exif_segment(6) + exif_segment(3), 1)
        late = PLAIN.replace(END, exif_segment(6) + END)

        self.assertIn(turned(6), clean_picture(twice).content)
        self.assertNotIn(turned(3), clean_picture(twice).content)
        self.assertEqual(clean_picture(late).content, PLAIN)

    def test_the_first_block_counts_whatever_it_says(self):
        good, broken = exif_segment(6), segment(0xE1, b"Exif\0\0XX*\0" + exif(6)[4:])
        for name, first in {"upright": exif_segment(1), "nonsense": exif_segment(9), "broken": broken}.items():
            with self.subTest(name):
                self.assertEqual(clean_picture(PLAIN.replace(START, START + first + good, 1)).content, PLAIN)
        said = segment(0xE1, b"Exif\0\0" + turned(6))
        for name, passed_over in {
            "nothing in it": segment(0xE1, b"Exif\0\0"),
            "XMP": METADATA["XMP"],
            "a name that isn't whole": segment(0xE1, b"Exif\0"),
        }.items():
            with self.subTest(name):
                self.assertEqual(
                    clean_picture(PLAIN.replace(START, START + passed_over + good, 1)).content,
                    PLAIN.replace(START, START + said, 1),
                )
        odd = segment(0xE1, b"Exif\0\1" + exif(6))
        self.assertIn(turned(6), clean_picture(PLAIN.replace(START, START + odd, 1)).content)

    def test_the_first_tag_that_makes_sense_counts(self):
        def tag(kind: int, amount: int, turn: int) -> bytes:
            return struct.pack(">HHIHH", 0x0112, kind, amount, turn, 0)

        for tags, turn in (
            ((tag(3, 1, 9), tag(3, 1, 6)), 6),
            ((tag(4, 1, 3), tag(3, 1, 6)), 6),
            ((tag(3, 2, 3), tag(3, 1, 6)), 6),
            ((tag(3, 1, 1), tag(3, 1, 6)), None),
            ((tag(1, 1, 6),), None),
        ):
            # The count may promise more than there is; what stands behind the counted ones isn't read.
            for count in (len(tags), 500):
                with self.subTest(turn=turn, count=count):
                    block = b"MM\0*" + struct.pack(">IH", 8, count) + b"".join(tags)
                    said = segment(0xE1, b"Exif\0\0" + turned(turn)) if turn else b""
                    given = PLAIN.replace(START, START + segment(0xE1, b"Exif\0\0" + block), 1)
                    self.assertEqual(clean_picture(given).content, PLAIN.replace(START, START + said, 1))
        behind = b"MM\0*" + struct.pack(">IH", 8, 1) + tag(3, 1, 9) + tag(3, 1, 6)
        given = PLAIN.replace(START, START + segment(0xE1, b"Exif\0\0" + behind), 1)
        self.assertEqual(clean_picture(given).content, PLAIN)

    def test_the_first_whole_profile_counts_and_a_part_that_does_not_fit_before_it_ends_the_search(self):
        first, second = profile(b"GPS"), profile(b"GPS", version=4)
        halves = profile_segments(first, (1, 2), (2, 2))
        half = len(halves) // 2
        kept = PLAIN.replace(START, START + profile_segments(rebuilt(first) or b"", (1, 1)), 1)
        whole, other = profile_segments(first, (1, 1)), profile_segments(second, (1, 1))
        empty = segment(0xE2, b"ICC_PROFILE\0\1\1")
        for name, segments, expected in (
            ("twice", whole + whole, kept),
            ("then another", whole + other, kept),
            ("in parts, twice", halves + halves, kept),
            ("after one with nothing in it", empty + whole, kept),
            ("after a broken one", profile_segments(b"x" * 400, (1, 1)) + whole, PLAIN),
            ("in the middle of another", halves[:half] + other + halves[half:], PLAIN),
            ("with a part twice before it is whole", halves[:half] + halves, PLAIN),
            ("after half of one", halves[:half] + whole, PLAIN),
            ("after part 0", profile_segments(first, (0, 1)) + whole, PLAIN),
            ("after one of no parts", profile_segments(first, (1, 0)) + whole, PLAIN),
        ):
            with self.subTest(name):
                self.assertEqual(clean_picture(PLAIN.replace(START, START + segments, 1)).content, expected)

    def test_a_colour_profile_is_made_anew_from_its_parts_in_any_order(self):
        for numbers in (((1, 1),), ((1, 3), (2, 3), (3, 3))):
            with self.subTest(numbers):
                given = profile_segments(profile(b"GPS"), *numbers)
                expected = profile_segments(rebuilt(profile(b"GPS")) or b"", (1, 1))
                self.assertEqual(
                    clean_picture(PLAIN.replace(START, START + given, 1)).content,
                    PLAIN.replace(START, START + expected, 1),
                )

    def test_a_long_profile_is_written_in_parts_again(self):
        long = profile(b"GPS", curve=b"curv" + bytes(4) + struct.pack(">I", 40000) + bytes(80000))
        content = clean_picture(
            PLAIN.replace(START, START + profile_segments(long, *((n, 5) for n in range(1, 6))), 1)
        ).content

        self.assertEqual(content.count(b"ICC_PROFILE\0\x01\x02"), 1)
        self.assertEqual(content.count(b"ICC_PROFILE\0\x02\x02"), 1)
        self.assertEqual(clean_picture(content).content, content)

    def test_a_profile_whose_parts_do_not_add_up_goes_as_decoders_ignore_it(self):
        for numbers in (((1, 2),), ((1, 2), (1, 2)), ((1, 2), (2, 3)), ((0, 1),)):
            with self.subTest(numbers):
                given = profile_segments(profile(b"GPS"), *numbers)
                self.assertEqual(clean_picture(PLAIN.replace(START, START + given, 1)).content, PLAIN)

    def test_a_printers_colours_stay_said_to_be_inverted(self):
        print_ready = START + QUANTIZATION + frame(components=4) + HUFFMAN + scan(components=4) + END
        self.assertEqual(clean_picture(print_ready).content, print_ready)
        for transform in (0, 2):
            with self.subTest(transform):
                adobe = segment(0xEE, b"Adobe\0\x64\0\0\0\0" + bytes([transform]))
                noisy = segment(0xEE, b"Adobe\0\x65\x80GPS" + bytes([transform]) + b"GPS")
                self.assertEqual(
                    clean_picture(print_ready.replace(START, START + noisy, 1)).content,
                    print_ready.replace(START, START + adobe, 1),
                )


PNG_METADATA = {
    "a text": chunk(b"tEXt", b"Comment\0GPS"),
    "a zipped text": chunk(b"zTXt", b"Raw profile type exif\0\0" + zlib.compress(b"GPS")),
    "XMP": chunk(b"iTXt", b"XML:com.adobe.xmp\0\0\0\0\0GPS"),
    "the time": chunk(b"tIME", bytes((7, 232, 5, 17, 20, 15, 0))),
    "a chunk of its own": chunk(b"gpSx", b"GPS"),
    "a gamma that is too long": chunk(b"gAMA", bytes(4) + b"GPS"),
    "a damaged gamma": chunk(b"gAMA", bytes(4))[:-3] + b"GPS",
    "a camera's EXIF, upright": chunk(b"eXIf", exif(1)),
    "a profile that isn't one": chunk(b"iCCP", b"GPS\0\0" + zlib.compress(b"GPS")),
    "a profile that isn't zipped": chunk(b"iCCP", b"GPS\0\0GPS"),
}


class CleanPngTest(unittest.TestCase):
    def test_a_picture_without_metadata_stays_byte_for_byte(self):
        picture = clean_picture(png())

        self.assertEqual(
            (picture.content, picture.mime_type, picture.width, picture.height), (png(), "image/png", 1, 1)
        )

    def test_metadata_goes_before_and_after_the_data(self):
        for name, metadata in PNG_METADATA.items():
            with self.subTest(name):
                self.assertEqual(clean_picture(png(metadata, after_data=metadata) + b"PKGPS").content, png())

    def test_colours_transparency_and_frames_stay(self):
        kept = (
            chunk(b"gAMA", bytes(4)),
            chunk(b"cHRM", bytes(32)),
            chunk(b"sRGB", b"\0"),
            chunk(b"cICP", bytes(4)),
            chunk(b"acTL", bytes(8)),
            chunk(b"fcTL", bytes(26)),
            chunk(b"PLTE", bytes(6)),
            chunk(b"tRNS", bytes(2)),
        )
        frames = chunk(b"fcTL", bytes(26)) + chunk(b"fdAT", b"1234data")

        self.assertEqual(clean_picture(png(*kept, after_data=frames)).content, png(*kept, after_data=frames))

    def test_how_it_is_turned_stays_where_it_stood(self):
        given, kept = chunk(b"eXIf", exif(6)), chunk(b"eXIf", turned(6))

        self.assertEqual(clean_picture(png(given)).content, png(kept))
        self.assertEqual(clean_picture(png(after_data=given)).content, png(after_data=kept))

    def test_a_colour_profile_is_made_anew_unless_a_decoder_ignores_it(self):
        given = chunk(b"iCCP", b"SERIAL\0\0" + zlib.compress(profile(b"GPS")))
        kept = chunk(b"iCCP", b"Colours\0\0" + zlib.compress(rebuilt(profile(b"GPS")) or b""))

        self.assertEqual(clean_picture(png(given, given)).content, png(kept))
        self.assertEqual(clean_picture(png(after_data=given)).content, png())
        self.assertEqual(clean_picture(png(given[:-1] + b"!")).content, png())

    def test_the_first_word_about_turning_or_colours_counts_whatever_it_says(self):
        turn, colours = chunk(b"eXIf", exif(6)), chunk(b"iCCP", b"x\0\0" + zlib.compress(profile(b"GPS")))
        for name, first, then in (
            ("upright", chunk(b"eXIf", exif(1)), turn),
            ("a broken block", chunk(b"eXIf", b"GPS"), turn),
            ("an empty block", chunk(b"eXIf", b""), turn),
            ("a profile that isn't zipped", PNG_METADATA["a profile that isn't zipped"], colours),
            ("a profile whose end is missing", chunk(b"iCCP", colours[8:-8]), colours),
        ):
            with self.subTest(name):
                self.assertEqual(clean_picture(png(first, then)).content, png())
        damaged = chunk(b"eXIf", exif(3))[:-1] + b"!"
        self.assertEqual(clean_picture(png(damaged, turn, turn)).content, png(chunk(b"eXIf", turned(6))))

    def test_only_the_end_may_be_missing(self):
        whole = png(PNG_METADATA["a text"])
        for length in range(len(whole)):
            with self.subTest(length=length):
                if length >= len(whole) - 12:
                    self.assertEqual(clean_picture(whole[:length]).content, png())
                else:
                    with self.assertRaises(NotAPicture):
                        clean_picture(whole[:length])
        for ending in (chunk(b"IEND", b"GPS"), chunk(b"IEND", b"")[:-1] + b"!"):
            self.assertEqual(clean_picture(whole[:-12] + ending).content, png())
        with self.assertRaises(NotAPicture):
            clean_picture(whole[:-12] + b"GPS 47.3769")

    def test_what_it_does_not_understand_is_refused(self):
        whole = png()
        header, data = whole[8:33], whole[33:-12]
        for name, content in {
            "an unknown chunk a decoder needs": png(chunk(b"GPSx", b"")),
            "a palette of no whole colours": png(chunk(b"PLTE", bytes(4))),
            "damaged data": whole.replace(data, data[:-1] + bytes([data[-1] ^ 1])),
            "no data": whole.replace(data, b""),
            "two headers": whole.replace(header, header * 2),
            "data before the header": whole[:8] + data + whole[8:],
            "a header of an unknown depth": whole.replace(header, chunk(b"IHDR", b"\0\0\0\1\0\0\0\1\7\0\0\0\0")),
            "no width": whole.replace(header, chunk(b"IHDR", b"\0\0\0\0\0\0\0\1\x08\0\0\0\0")),
        }.items():
            with self.subTest(name), self.assertRaises(NotAPicture):
                clean_picture(content)

    def test_a_profile_that_unpacks_to_far_too_much_is_dropped_before_it_does(self):
        packing = zlib.compressobj(9)
        bomb = b"".join(packing.compress(bytes(1_000_000)) for _ in range(200)) + packing.flush()
        content = png(chunk(b"iCCP", b"x\0\0" + bomb))
        tracemalloc.start()
        self.addCleanup(tracemalloc.stop)

        self.assertEqual(clean_picture(content).content, png())
        self.assertLess(tracemalloc.get_traced_memory()[1], 20_000_000)


LOSSY = (b"VP8 ", b"\x30\x01\x00\x9d\x01\x2a" + struct.pack("<HH", 3, 2) + b"data!")
LOSSLESS = (b"VP8L", b"\x2f" + struct.pack("<I", 2 | 1 << 14) + b"data")


def head(features: int) -> tuple[bytes, bytes]:
    return b"VP8X", bytes((features, 0, 0, 0)) + b"\x02\0\0\x01\0\0"


class CleanWebpTest(unittest.TestCase):
    def test_a_simple_picture_stays_byte_for_byte_without_what_follows(self):
        for picture in (LOSSY, LOSSLESS):
            with self.subTest(picture[0]):
                clean = clean_picture(webp(picture) + b"PKGPS")

                self.assertEqual((clean.content, clean.mime_type), (webp(picture), "image/webp"))
                self.assertEqual((clean.width, clean.height), (3, 2))

    def test_metadata_goes_and_is_no_longer_announced(self):
        given = webp(head(0x0C), (b"gpSx", b"GPS"), LOSSY, (b"EXIF", exif(1)), (b"XMP ", b"<x GPS='47'/>"))

        self.assertEqual(clean_picture(given).content, webp(head(0), LOSSY))

    def test_what_draws_it_stays(self):
        frame_head = bytes(range(16))
        frame = frame_head + webp_chunk(b"ALPH", b"see") + webp_chunk(*LOSSY)
        noisy = frame_head + webp_chunk(b"ALPH", b"see") + webp_chunk(*LOSSY) + webp_chunk(b"gpSx", b"GPS")
        see_through = webp(head(0x10), (b"ALPH", b"see"), LOSSY)

        self.assertEqual(clean_picture(see_through).content, see_through)
        self.assertEqual(
            clean_picture(webp(head(0x12), (b"ANIM", bytes(6) + b"GPS"), (b"ANMF", noisy), (b"ANMF", frame))).content,
            webp(head(0x12), (b"ANIM", bytes(6)), (b"ANMF", frame), (b"ANMF", frame)),
        )

    def test_the_first_word_about_turning_or_colours_counts_whatever_it_says(self):
        given = webp(
            head(0x28), (b"ICCP", b"GPS"), (b"ICCP", profile(b"GPS")), LOSSY, (b"EXIF", exif(1)), (b"EXIF", exif(6))
        )

        self.assertEqual(clean_picture(given).content, webp(head(0), LOSSY))

    def test_how_it_is_turned_and_its_colours_stay_if_they_were_announced(self):
        kept = webp(head(0x28), (b"ICCP", rebuilt(profile(b"GPS")) or b""), LOSSY, (b"EXIF", turned(8)))
        for prefix in (b"", b"Exif\0\0"):
            chunks = ((b"ICCP", profile(b"GPS")), LOSSY, (b"EXIF", prefix + exif(8)))
            with self.subTest(prefix):
                self.assertEqual(clean_picture(webp(head(0x28), *chunks)).content, kept)
                self.assertEqual(clean_picture(webp(head(0), *chunks)).content, webp(head(0), LOSSY))

    def test_what_it_does_not_understand_is_refused(self):
        for name, content in {
            "cut off": webp(LOSSY)[:-1],
            "no picture": webp(head(0)),
            "nothing": webp(),
            "a chunk longer than the file": webp((b"VP8 ", LOSSY[1])).replace(b"VP8 \x0f", b"VP8 \xff"),
            "a picture that isn't one": webp((b"VP8 ", b"GPS" * 9)),
            "a frame without a picture": webp(head(2), (b"ANIM", bytes(6)), (b"ANMF", bytes(16))),
        }.items():
            with self.subTest(name), self.assertRaises(NotAPicture):
                clean_picture(content)


class CleanPictureTest(unittest.TestCase):
    def test_no_upload_takes_long(self):
        """At 2 MB, what a guest may send: 500 profiles took half a minute once, holding the write lock."""
        size = 2_000_000
        wide = profile(b"GPS", curve=b"curv" + bytes(4) + struct.pack(">I", 600_000) + bytes(1_200_000))
        many = chunk(b"iCCP", b"x\0\0" + zlib.compress(wide))
        empty = chunk(b"iCCP", b"x\0\0" + zlib.compress(bytes(4_000_000)))
        for name, content in {
            "profiles in a PNG": png(*[many] * (size // len(many))),
            "damaged profiles in a PNG": png(*[many[:-1] + b"!"] * (size // len(many))),
            "useless profiles in a PNG": png(*[empty] * (size // len(empty))),
            "profiles in a WebP": webp(head(0x20), *[(b"ICCP", profile(b"GPS"))] * (size // 900), LOSSY),
            "tiny chunks in a PNG": png(chunk(b"tEXt", b"") * (size // 12)),
            "tiny chunks in a WebP": webp(head(0), *[(b"XMP ", b"")] * (size // 8), LOSSY),
            "tiny segments": PLAIN.replace(START, START + segment(0xE1, b"") * (size // 4), 1),
        }.items():
            with self.subTest(name):
                began = time.process_time()
                clean_picture(content)
                self.assertLess(time.process_time() - began, 3)

    def test_other_types_are_refused(self):
        for content in (b"", b"GIF89a", b"<svg/>", b"\0\0\0\x18ftypheic", b"RIFF\x04\0\0\0WAVE"):
            with self.subTest(content), self.assertRaises(NotAPicture):
                clean_picture(content)

    def test_a_damaged_file_is_refused_or_cleaned_and_nothing_else(self):
        """Any other error would be a 500 for whoever uploads it."""
        pictures = (
            PLAIN.replace(START, START + exif_segment(6) + profile_segments(profile(b"GPS"), (1, 1)), 1),
            png(chunk(b"eXIf", exif(6)), chunk(b"iCCP", b"x\0\0" + zlib.compress(profile(b"GPS")))),
            webp(head(0x28), (b"ICCP", profile(b"GPS")), LOSSY, (b"EXIF", exif(8))),
        )
        chance = random.Random(4)
        for picture in pictures:
            for _ in range(1000):
                damaged = bytearray(picture)
                for _ in range(chance.randint(1, 4)):
                    damaged[chance.randrange(len(damaged))] = chance.choice((0, 1, 127, 255, chance.randrange(256)))
                try:
                    clean = clean_picture(bytes(damaged)).content
                except NotAPicture:
                    continue
                self.assertEqual(clean_picture(clean).content, clean)
