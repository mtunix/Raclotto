import base64
import json
import unittest

from pydantic import TypeAdapter, ValidationError

from back.src.dto.base import Name, OptionalName
from back.src.dto.user import MAX_PICTURE_BYTES, Color, UploadedPicture

names = TypeAdapter(Name)
optional_names = TypeAdapter(OptionalName)
colors = TypeAdapter(Color)
pictures = TypeAdapter(UploadedPicture)


def data_url(size: int, mime_type: str = "image/png") -> str:
    return f"data:{mime_type};base64,{base64.b64encode(b'\0' * size).decode()}"


class NameTest(unittest.TestCase):
    def test_one_to_100_characters(self):
        for name in ("a", "ä" * 100, "🧀" * 100):
            with self.subTest(name=name[:3]):
                self.assertEqual(names.validate_python(name), name)
        for name in ("", "a" * 101):
            with self.subTest(name=name[:3]), self.assertRaises(ValidationError):
                names.validate_python(name)

    def refusal(self, adapter: TypeAdapter[str], name: str) -> tuple[str, str]:
        with self.assertRaises(ValidationError) as raised:
            adapter.validate_python(name)
        [issue] = raised.exception.errors()
        return issue["type"], issue["msg"]

    def test_they_come_cleaned(self):
        for name, cleaned in ((" ben ", "ben"), ("b\u200ben", "ben"), ("Ka\u0308se", "K\u00e4se"), ("a \n b", "a b")):
            with self.subTest(name=ascii(name)):
                self.assertEqual(names.validate_python(name), cleaned)
                self.assertEqual(names.validate_json(json.dumps(name)), cleaned)

    def test_one_nobody_would_see_is_refused_like_an_empty_one(self):
        too_short = self.refusal(names, "")
        self.assertEqual(too_short[0], "string_too_short")
        for name in ("   ", "\u200b", " \u200b\u3164", "\u2800"):
            with self.subTest(name=ascii(name)):
                self.assertEqual(self.refusal(names, name), too_short)
                self.assertEqual(optional_names.validate_python(name), "")

    def test_the_limit_holds_for_what_was_sent_and_for_what_is_stored(self):
        too_long = self.refusal(names, "a" * 101)
        # Cleaning writes this letter as two.
        for name in ("a" + " " * 100, "\u0958" * 51):
            with self.subTest(name=ascii(name)[:10]):
                self.assertEqual(self.refusal(names, name), too_long)
                self.assertEqual(self.refusal(optional_names, name), too_long)
        self.assertEqual(len(names.validate_python("\u0958" * 50)), 100)

    def test_the_schema_states_the_limits(self):
        self.assertEqual(names.json_schema(), {"type": "string", "minLength": 1, "maxLength": 100})
        self.assertEqual(optional_names.json_schema(), {"type": "string", "maxLength": 100})


class ColorTest(unittest.TestCase):
    def test_six_hex_digits_in_either_case(self):
        for color in ("#1890ff", "#ABCDEF", "#000000"):
            with self.subTest(color=color):
                self.assertEqual(colors.validate_python(color), color)

    def test_anything_else_is_refused(self):
        for color in ("red", "#12345", "#1234567", "#1890ffaa", "1890ff", "#12345g", "#fff", " #1890ff"):
            with self.subTest(color=color), self.assertRaises(ValidationError):
                colors.validate_python(color)


class UploadedPictureTest(unittest.TestCase):
    def test_png_jpeg_and_webp_data_urls_up_to_2_mb(self):
        for picture in (
            "data:image/png;base64,iVBORw0KGgo=",
            data_url(1, "image/jpeg"),
            data_url(2, "image/webp"),
            data_url(MAX_PICTURE_BYTES),
        ):
            with self.subTest(picture=picture[:30]):
                self.assertEqual(pictures.validate_python(picture), picture)

    def test_anything_else_is_refused(self):
        for picture in (
            "https://example.com/a.png",
            "http://example.com/a.png",
            "/pics/a.png",
            "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
            "data:image/gif;base64,R0lGODlh",
            "data:image/png,iVBORw0KGgo=",
            "data:image/png;base64,",
            data_url(MAX_PICTURE_BYTES + 1),
        ):
            with self.subTest(picture=picture[:40]), self.assertRaises(ValidationError):
                pictures.validate_python(picture)

    def test_the_base64_must_be_strict(self):
        for data in ("abc", "ab=c", "a===", "iVBORw0KGgo=\n", "iVBO Rw0KGgo=", "iVBORw0KGgo-"):
            with self.subTest(data=data), self.assertRaises(ValidationError):
                pictures.validate_python(f"data:image/png;base64,{data}")
