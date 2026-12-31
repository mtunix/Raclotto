import sys
import unicodedata
import unittest

from back.src.interactor.ingredient_names import same_name
from back.src.interactor.names import clean_name

ZWSP, ZWNJ, ZWJ = "\u200b", "\u200c", "\u200d"
# Shows an emoji in colour.
COLOUR = "\ufe0f"
KEYCAP = "\u20e3"


def tags(text: str) -> str:
    """Letters as the invisible tag characters that spell a flag's region, with the closing one."""
    return "".join(chr(0xE0000 + ord(letter)) for letter in text) + "\U000e007f"


class CleanNameTest(unittest.TestCase):
    def test_plain_names_stay(self):
        for name in ("ben", "Anna-Lena O'Neil", "Käse", "王小明", "محمد", "नेहा", "Zoë 2", "<b>"):
            with self.subTest(name=name):
                self.assertEqual(clean_name(name), name)

    def test_any_run_of_whitespace_is_one_space_and_none_at_the_ends(self):
        for name in (" ben  b ", "\tben\r\nb\n", "ben\u00a0\u2003b", "ben\u2028b", f" {ZWSP} ben {ZWSP} b {ZWSP}"):
            with self.subTest(name=ascii(name)):
                self.assertEqual(clean_name(name), "ben b")

    def test_both_ways_to_write_an_umlaut_are_one(self):
        self.assertEqual(clean_name("Ka\u0308se"), "K\u00e4se")
        # Joined only once nothing stands between them.
        self.assertEqual(clean_name(f"Ka{ZWSP}\u0308se"), "K\u00e4se")

    def test_what_nobody_sees_goes(self):
        looks_empty = "\u2800\u3164\u115f\u1160\uffa0"
        # No format characters to Unicode, but as invisible.
        joiners = "\u034f\u17b4\u17b5\u180b\u180c\u180d\u180f\ufe00\ufe0e\ufe0f\U000e0100\U000e01ef"
        invisible = [
            character
            for character in map(chr, range(sys.maxunicode + 1))
            if unicodedata.category(character) in ("Cc", "Cf", "Cs") and not character.isspace()
        ]
        self.assertGreater(len(invisible), 2000)
        kept = [ascii(c) for c in (*invisible, *looks_empty, *joiners) if clean_name(f"b{c}en{c}") != "ben"]
        self.assertEqual(kept, [])

    def test_nothing_is_left_of_a_name_nobody_sees(self):
        for name in ("   ", ZWSP, f" {ZWSP}\u3164 ", "\u2800", ZWJ, COLOUR, "\u202e\u202c", tags("gbsct")):
            with self.subTest(name=ascii(name)):
                self.assertEqual(clean_name(name), "")

    def test_emoji_stay_whole(self):
        for emoji in (
            "🧀",
            "🇩🇪",
            f"❤{COLOUR}",
            "❤\ufe0e",
            "👍🏽",
            f"1{COLOUR}{KEYCAP}",
            f"👩{ZWJ}🚀",
            f"👩🏽{ZWJ}🚀",
            f"👨{ZWJ}👩{ZWJ}👧{ZWJ}👦",
            f"❤{COLOUR}{ZWJ}🔥",
            f"🕵🏽{ZWJ}♂{COLOUR}",
            f"🏳{COLOUR}{ZWJ}⚧{COLOUR}",
            f"🐈{ZWJ}⬛",
            f"🙂{ZWJ}↔{COLOUR}",
            f"🏃🏽{ZWJ}♀{COLOUR}{ZWJ}➡{COLOUR}",
            "🏴" + tags("gbsct"),
        ):
            for name in (emoji, f"ben{emoji}", f"{emoji} ben", emoji * 2):
                with self.subTest(name=ascii(name)):
                    self.assertEqual(clean_name(name), name)

    def test_what_holds_an_emoji_together_goes_anywhere_else(self):
        for name, cleaned in (
            (f"b{ZWJ}en", "ben"),
            (f"b{ZWNJ}en", "ben"),
            (f"ben{COLOUR}", "ben"),
            (f"b{tags('x')}en", "ben"),
            (f"1{COLOUR}", "1"),
            (f"👩{ZWJ}", "👩"),
            (f"{ZWJ}👩", "👩"),
            (f"👩{ZWJ}ben", "👩ben"),
            (f"👩{ZWJ}{ZWJ}🚀", "👩🚀"),
            (f"❤{COLOUR}{COLOUR}", f"❤{COLOUR}"),
            # A flag that never closes.
            ("🏴" + tags("gbsct")[:-1], "🏴"),
        ):
            with self.subTest(name=ascii(name)):
                self.assertEqual(clean_name(name), cleaned)

    def test_a_cleaned_name_is_clean(self):
        parts = ("e", "\u0301", " ", ZWJ, COLOUR, ZWSP, "👩", "🚀", "🏴", "1", KEYCAP, tags("a"), "\u2329", "\u2000")
        for first in parts:
            for second in parts:
                for third in parts:
                    for fourth in parts:
                        once = clean_name(first + second + third + fourth)
                        if clean_name(once) != once:
                            self.fail(ascii(first + second + third + fourth))


class SameNameTest(unittest.TestCase):
    def test_case_spelling_whitespace_and_what_nobody_sees_make_no_other_ingredient(self):
        for name in ("Käse", " KÄSE ", "Ka\u0308se", f"Kä{ZWSP}se", "käse\u00a0"):
            with self.subTest(name=ascii(name)):
                self.assertEqual(same_name(name), "käse")
        self.assertEqual(same_name("Raclette  Käse"), same_name("raclette käse"))
        self.assertNotEqual(same_name("Käse"), same_name("Kase"))

    def test_a_nameless_one_has_none(self):
        self.assertIsNone(same_name(None))


if __name__ == "__main__":
    unittest.main()
