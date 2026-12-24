import struct
import time
import unittest

from back.src.interactor.colour_profile import MAX_BYTES, rebuilt

CURVE = b"curv" + bytes(4) + struct.pack(">IH", 1, 563)


def point(x: float, y: float, z: float) -> bytes:
    return b"XYZ " + bytes(4) + struct.pack(">3i", *(round(value * 65536) for value in (x, y, z)))


def built(tags: dict[bytes, bytes], version: int = 2, secret: bytes = b"SERIAL") -> bytes:
    at, table, data = 132 + 12 * len(tags), b"", b""
    for name, tag in tags.items():
        table += name + struct.pack(">II", at + len(data), len(tag))
        data += tag + bytes(-len(tag) % 4)
    header = bytearray(128)
    header[:9] = struct.pack(">I", at + len(data)) + secret[:4].ljust(4) + bytes([version])
    header[12:24], header[24:36] = b"mntrRGB XYZ ", struct.pack(">6H", 2024, 5, 17, 20, 15, 0)
    header[36:40], header[48:56], header[84:100] = b"acsp", secret[:8].ljust(8), secret[:16].ljust(16)
    header[64:80] = struct.pack(">I3i", 1, 63190, 65536, 54061)
    return bytes(header) + struct.pack(">I", len(tags)) + table + data


def profile(secret: bytes, curve: bytes = CURVE, version: int = 2) -> bytes:
    """A display's, as a phone writes it, with ``secret`` wherever a text fits."""
    text = b"desc" + bytes(4) + struct.pack(">I", len(secret) + 1) + secret + bytes(79)
    points = {b"wtpt": point(0.9642, 1, 0.8249), b"rXYZ": point(0.515, 0.241, -0.001)}
    points |= {b"gXYZ": point(0.292, 0.692, 0.042), b"bXYZ": point(0.157, 0.067, 0.784)}
    curves = dict.fromkeys((b"rTRC", b"gTRC", b"bTRC"), curve)
    return built({b"desc": text, b"dmnd": text, b"cprt": text, b"vcgt": text, **points, **curves}, version, secret)


def tags_of(content: bytes) -> dict[bytes, bytes]:
    count = int.from_bytes(content[128:132])
    entries = (struct.unpack_from(">4sII", content, 132 + 12 * n) for n in range(count))
    return {name: content[start : start + length] for name, start, length in entries}


class RebuiltProfileTest(unittest.TestCase):
    def test_the_colours_stay_and_the_device_goes(self):
        for version in (2, 4):
            with self.subTest(version):
                given = profile(b"GPS SERIAL-123456", version=version)
                content = rebuilt(given)
                assert content is not None

                kept = tags_of(content)
                before = {name: tag for name, tag in tags_of(given).items() if name.endswith((b"XYZ", b"TRC", b"wtpt"))}
                self.assertEqual({name: tag for name, tag in kept.items() if name in before}, before)
                self.assertEqual(kept.keys() - before.keys(), {b"desc", b"cprt"})
                self.assertNotIn(b"GPS", content)
                self.assertNotIn(b"SERI", content)
                self.assertNotIn(struct.pack(">H", 2024), content[24:36])
                self.assertEqual(content[8:24], given[8:24])
                self.assertEqual(content[64:80], given[64:80])
                self.assertEqual(int.from_bytes(content[:4]), len(content))
                self.assertEqual(rebuilt(content), content)

    def test_what_stands_behind_or_between_the_numbers_goes(self):
        padded = point(1, 2, 3)[:4] + b"GPS!" + point(1, 2, 3)[8:] + b"GPS"
        content = rebuilt(built({b"rXYZ": padded}))
        assert content is not None

        self.assertEqual(tags_of(content)[b"rXYZ"], point(1, 2, 3))

    def test_a_tag_that_is_not_for_colours_goes_whatever_its_type(self):
        content = rebuilt(built({b"rXYZ": point(1, 2, 3), b"lumi": point(0, 312.5, 0), b"SERI": CURVE}))
        assert content is not None

        self.assertEqual(tags_of(content).keys(), {b"desc", b"cprt", b"rXYZ"})

    def test_every_form_of_curve_and_table_is_measured(self):
        parametric = b"para" + bytes(4) + struct.pack(">HH", 3, 0) + bytes(20)
        table8 = b"mft1" + bytes(4) + bytes((3, 3, 2, 0)) + bytes(36) + bytes(256 * 3 + 8 * 3 + 256 * 3)
        table16 = b"mft2" + bytes(4) + bytes((4, 3, 2, 0)) + bytes(36) + struct.pack(">HH", 2, 2)
        table16 += bytes(2 * (2 * 4 + 16 * 3 + 2 * 3))
        for tag in (CURVE, parametric, table8, table16):
            with self.subTest(tag[:4]):
                content = rebuilt(built({b"A2B0": tag + b"GPS"}))
                assert content is not None
                self.assertEqual(tags_of(content)[b"A2B0"], tag)
                # Too short for what it says: left out, and without any colours no profile is left.
                self.assertIsNone(rebuilt(built({b"A2B0": tag[:-1]})))

    def test_tags_may_share_their_bytes_but_not_overlap(self):
        """200 names for one large tag would make 200 copies of it."""
        whole = profile(b"GPS")
        entry = {name: 132 + 12 * n for n, name in enumerate(tags_of(whole))}

        def moved(name: bytes, start: int, length: int) -> bytes:
            at = entry[name]
            return whole[: at + 4] + struct.pack(">II", start, length) + whole[at + 12 :]

        start, length = struct.unpack_from(">II", whole, entry[b"rTRC"] + 4)
        self.assertEqual(tags_of(rebuilt(moved(b"gTRC", start, length)) or b"")[b"gTRC"], CURVE)
        past = built({b"rXYZ": point(1, 2, 3)})
        for name, broken in {
            "from inside another": moved(b"gTRC", start + 4, length),
            "around another": moved(b"gTRC", start - 20, length + 20),
            "over the list of tags": moved(b"gTRC", 200, length),
            "one byte past the end": past[:140] + struct.pack(">I", 21) + past[144:],
        }.items():
            with self.subTest(name):
                self.assertIsNone(rebuilt(broken))
        self.assertIsNotNone(rebuilt(moved(b"vcgt", start + 4, length)))

    def test_a_profile_without_texts_may_grow_by_the_two_every_profile_must_have(self):
        for version in (2, 4):
            tiny = built({b"rXYZ": point(1, 2, 3), b"rTRC": CURVE}, version)
            content = rebuilt(tiny)
            assert content is not None
            with self.subTest(version):
                self.assertGreater(len(content), len(tiny))
                self.assertEqual(rebuilt(content), content)

    def test_only_so_many_bytes_and_tags(self):
        def of_size(size: int) -> bytes:
            count = (size - 132 - 12 - 12) // 2
            return built({b"rTRC": b"curv" + bytes(4) + struct.pack(">I", count) + bytes(2 * count)})

        def with_tags(count: int) -> bytes:
            return built({b"rXYZ": point(1, 2, 3), **{b"x%03d" % n: b"" for n in range(count - 1)}})

        self.assertEqual(len(of_size(MAX_BYTES)), MAX_BYTES)
        self.assertIsNotNone(rebuilt(of_size(MAX_BYTES - 256)))
        # Its texts would take it over the limit, so a second pass would drop it.
        self.assertIsNone(rebuilt(of_size(MAX_BYTES)))
        self.assertIsNone(rebuilt(built({b"rXYZ": point(1, 2, 3), b"vcgt": bytes(MAX_BYTES)})))
        self.assertIsNotNone(rebuilt(with_tags(200)))
        self.assertIsNone(rebuilt(with_tags(201)))

    def test_what_is_no_profile_is_none(self):
        whole = profile(b"GPS")
        for name, content in {
            "nothing": b"",
            "a text": b"GPS" * 100,
            "cut off": whole[:-1],
            "a tag outside of it": built({b"rXYZ": point(1, 2, 3)}).replace(b"rXYZ\0\0\0", b"rXYZ\xff\0\0", 1),
            "no colours": built({b"desc": b"text"}),
            "more tags than it has room for": whole[:128] + b"\0\0\0\xc8" + whole[132:200],
        }.items():
            with self.subTest(name):
                self.assertIsNone(rebuilt(content))

    def test_a_hostile_profile_is_done_in_time(self):
        # 255 channels of 255 points each; and 200 names for one large tag.
        vast = b"mft1" + bytes(4) + bytes((255, 255, 255)) + bytes(2000)
        large = b"curv" + bytes(4) + struct.pack(">I", 1_900_000) + bytes(3_800_000)
        shared = bytearray(built({b"rTRC": large, **{b"x%03d" % n: b"" for n in range(199)}}))
        for n in range(1, 200):
            shared[136 + 12 * n : 144 + 12 * n] = shared[136:144]
        start = time.perf_counter()

        self.assertIsNone(rebuilt(built({b"A2B0": vast})))
        content = rebuilt(bytes(shared))
        assert content is not None
        self.assertLess(len(content), MAX_BYTES)
        self.assertLess(time.perf_counter() - start, 2)
