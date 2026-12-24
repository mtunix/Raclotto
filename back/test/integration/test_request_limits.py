import base64

from back.src.driver.database import db
from back.src.dto.base import ErrorResponseDto
from back.src.entity.ingredient import IngredientType
from back.src.interactor.profile_pictures import set_image_generator
from back.test import pictures
from back.test.integration.test_profile_pictures import FakeImageGenerator
from back.test.pictures import PICTURE
from back.test.support import AppTest


def data_url(size: int, mime_type: str = "image/png") -> str:
    return f"data:{mime_type};base64,{base64.b64encode(b'\0' * size).decode()}"


def webp_url(size: int) -> str:
    """A WebP of ``size`` bytes, all of them its picture's."""
    body = b"\x30\x01\x00\x9d\x01\x2a\x01\0\x01\0"
    return pictures.data_url(pictures.webp((b"VP8 ", body.ljust(size - 20, b"\0"))), "image/webp")


class RequestLimitsTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.session = self.make_session("s1", creator=self.ana)
        self.potato = self.make_ingredient(self.session, "Potato")
        self.pan = self.make_pan(self.ana, self.session, [self.potato])

    def assert_invalid(self, response, pointer: str):
        self.assertEqual(response.status_code, 400, response.json)
        self.assertEqual([e["source"]["pointer"] for e in response.json["errors"]], [pointer])

    def update_me(self, **body):
        return self.call("PATCH", "/auth/me", self.ana, body=body)

    def register(self, name: str = "ben", **body):
        token = self.make_invite(self.ana).token
        return self.call("POST", "/auth/register", body={"token": token, "name": name, "password": "pw-12345", **body})

    def join(self, name: str = "gus", **body):
        return self.call("POST", "/auth/join", body={"join_code": self.session.join_code, "name": name, **body})

    def test_a_body_over_5_mb_is_413(self):
        response = self.update_me(profile_picture=data_url(5 * 1024 * 1024))

        self.assertEqual(response.status_code, 413)
        [error] = ErrorResponseDto.model_validate(response.json).errors
        self.assertEqual((error.status, error.code), (413, "api_error_code.request_too_large"))

    def test_every_name_takes_100_characters_and_no_more(self):
        s1 = {"session_key": "s1"}
        ingredient = {"type": IngredientType.FILL.value, "vegan": True}
        cases = {
            "register": lambda name: self.register(name),
            "join": lambda name: self.join(name),
            "update me": lambda name: self.update_me(name=name),
            "create session": lambda name: self.call("POST", "/sessions", self.ana, body={"name": name}),
            "rename session": lambda name: self.call(
                "PATCH", f"/sessions/{self.session.id}", self.ana, body={"name": name}
            ),
            "create pan": lambda name: self.call(
                "POST", "/pans", self.ana, query=s1, body={"ingredients": [self.potato.id], "name": name}
            ),
            "rename pan": lambda name: self.call("PATCH", f"/pans/{self.pan.id}", self.ana, body={"name": name}),
            "create ingredient": lambda name: self.call(
                "POST", "/ingredients", self.ana, query=s1, body={"name": name, **ingredient}
            ),
            "rename ingredient": lambda name: self.call(
                "PATCH", f"/ingredients/{self.potato.id}", self.ana, body={"name": name}
            ),
            "import ingredients": lambda name: self.call(
                "POST", "/ingredients/import", self.ana, query=s1, body={"ingredients": [{"name": name, **ingredient}]}
            ),
            "reimport ingredients": lambda name: self.call(
                "POST",
                "/ingredients/reimport",
                self.ana,
                query=s1,
                body={"ingredients": [{"name": name, **ingredient}]},
            ),
            "create preparation type": lambda name: self.call(
                "POST", "/preparation_type", self.ana, query=s1, body={"name": name}
            ),
        }
        for letter, (case, send) in zip("abcdefghijklmnop", cases.items(), strict=False):
            with self.subTest(case):
                too_long = send(letter * 101)
                self.assertEqual(too_long.status_code, 400, too_long.json)
                self.assertTrue(too_long.json["errors"][0]["source"]["pointer"].endswith("/name"), too_long.json)

                response = send(letter * 100)
                self.assertIn(response.status_code, (200, 201), response.json)

    def test_names_stored_before_the_limit_are_still_shown(self):
        self.ana.name = "a" * 150
        db.session.commit()

        response = self.call("GET", "/auth/me", self.ana)

        self.assertEqual((response.status_code, response.json["name"]), (200, "a" * 150))

    def test_a_color_is_six_hex_digits_or_null(self):
        for color in ("red", "#12345"):
            with self.subTest(color=color):
                self.assert_invalid(self.update_me(color=color), "/body/color")

        for accepted in ("#1890ff", "#ABCDEF", None):
            with self.subTest(color=accepted):
                response = self.update_me(color=accepted)
                self.assertEqual(response.status_code, 200, response.json)
                self.assertEqual(response.json["color"], accepted or "#b45309")

    def served(self, address: str | None) -> str | None:
        """What the picture's address serves, as the data URL it was sent as."""
        if address is None:
            return None
        response = self.client.get(address)
        self.assertEqual(response.status_code, 200)
        return f"data:{response.mimetype};base64,{base64.b64encode(response.data).decode()}"

    def test_an_uploaded_picture_is_a_png_jpeg_or_webp_data_url_up_to_2_mb(self):
        for picture in (
            "https://example.com/ana.png",
            "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
            data_url(2 * 1024 * 1024 + 1),
            "data:image/png;base64,abc",
        ):
            with self.subTest(picture=picture[:40]):
                self.assert_invalid(self.update_me(profile_picture=picture), "/body/profile_picture")

        for accepted in (PICTURE, webp_url(2 * 1024 * 1024), None):
            with self.subTest(picture=accepted and accepted[:40]):
                response = self.update_me(profile_picture=accepted)
                self.assertEqual(response.status_code, 200, response.json)
                self.assertEqual(self.served(response.json["profile_picture"]), accepted)

    def test_a_picture_that_cannot_be_read_is_400_with_a_code_of_its_own(self):
        broken = data_url(100)
        for case, send in (("me", self.update_me), ("register", self.register), ("join", self.join)):
            with self.subTest(case):
                response = send(profile_picture=broken)
                self.assert_invalid(response, "/body/profile_picture")
                self.assertEqual(response.json["errors"][0]["code"], "api_error_code.picture_unreadable")
        self.assertIsNone(self.call("GET", "/auth/me", self.ana).json["profile_picture"])

    def test_registration_and_guest_join_take_the_same_pictures(self):
        for case, send in (("register", self.register), ("join", self.join)):
            with self.subTest(case):
                self.assert_invalid(send(profile_picture="https://example.com/x.png"), "/body/profile_picture")
                response = send(profile_picture=PICTURE)
                self.assertEqual(response.status_code, 200, response.json)
                self.assertEqual(self.served(response.json["user"]["profile_picture"]), PICTURE)

    def test_a_generated_picture_is_saved_whatever_its_size(self):
        large = webp_url(3 * 1024 * 1024).partition(",")[2]
        previous = set_image_generator(FakeImageGenerator(image=large))
        self.addCleanup(set_image_generator, previous)

        response = self.call("POST", "/images/generate-profile-picture", self.ana, body={})

        self.assertEqual(response.status_code, 200, response.json)
        me = self.call("GET", "/auth/me", self.ana).json
        self.assertEqual(self.served(me["profile_picture"]), f"data:image/webp;base64,{large}")
