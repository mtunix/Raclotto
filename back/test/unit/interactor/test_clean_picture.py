import base64
import time
import unittest

from back.src.interactor.clean_picture import MAX_SCANS, NotAPicture, clean_jpeg


def segment(marker: int, body: bytes) -> bytes:
    return bytes((0xFF, marker)) + (len(body) + 2).to_bytes(2) + body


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
            "four components": PLAIN.replace(frame(), frame(components=4)),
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

    def test_a_picture_cut_off_anywhere_is_refused(self):
        whole = START + EXIF + b"".join(PROGRESSIVE) + END
        for length in range(len(whole)):
            with self.subTest(length=length), self.assertRaises(NotAPicture):
                clean_jpeg(whole[:length])

    def test_a_hostile_file_takes_no_longer_than_its_size_allows(self):
        size = 2_000_000
        cases = {
            "nothing but FF": START + b"\xff" * size,
            "FF in a scan": START + frame() + scan(b"\xff" * size),
            "FF in a scan, then escaped": START + frame() + scan(b"\xff" * size + b"\x00"),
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
