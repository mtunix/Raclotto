import base64
from datetime import timedelta

from pydantic import TypeAdapter

from back.src.auth.throttle import GenerationLimit
from back.src.driver.database import db
from back.src.dto.profile_picture import GeneratedPictureDto, ProfilePictureDto
from back.src.entity.rating import Rating
from back.src.interactor.pan_photos import PanPhotos
from back.src.interactor.profile_pictures import GeminiImageGenerator, set_image_generator
from back.src.repository.level_repository import LevelRepository
from back.test.integration.test_profile_pictures import (
    IMAGE,
    FakeImageGenerator,
    RaisingImageGenerator,
    add_picture,
)
from back.test.support import AppTest
from back.test.unit.interactor.test_clean_picture import PLAIN


class ImageApiTest(AppTest):
    def setUp(self):
        super().setUp()
        self.fake = FakeImageGenerator()
        self.previous = set_image_generator(self.fake)
        self.levels = LevelRepository().all_ordered()
        self.ana = self.make_user("ana", experience_points=self.levels[2].required_experience)
        self.ben = self.make_user("ben")

    def tearDown(self):
        set_image_generator(self.previous)
        super().tearDown()

    def history(self, user) -> list[ProfilePictureDto]:
        response = self.call("GET", f"/images/profile-picture-history/{user.id}", self.ben)
        self.assertEqual(response.status_code, 200, response.json)
        return TypeAdapter(list[ProfilePictureDto]).validate_python(response.json)

    def guest(self):
        guest = self.make_user("gus")
        guest.password = None
        db.session.commit()
        return guest

    def without_api_key(self):
        set_image_generator(GeminiImageGenerator(api_key=None))

    def assert_error(self, response, status: int, code: str, title: str | None = None):
        self.assertEqual(response.status_code, status, response.json)
        [error] = response.json["errors"]
        self.assertEqual(error["code"], code)
        if title is not None:
            self.assertEqual(error["title"], title)

    def test_history_is_newest_first_with_its_levels(self):
        old = add_picture(self.ana, "/static/old.png", 10, level_id=self.levels[0].id)
        removed = add_picture(self.ana, None, 5)
        new = add_picture(self.ana, "data:image/png;base64,abc", 1, candidate=True, level_id=self.levels[1].id)
        add_picture(self.ben, "/static/ben.png", 1)

        response = self.call("GET", f"/images/profile-picture-history/{self.ana.id}", self.ben)

        self.assertEqual(response.status_code, 200)
        self.assertEqual([e["id"] for e in response.json], [new.id, removed.id, old.id])
        self.assertEqual(
            response.json[0],
            {
                "id": new.id,
                "profile_picture": f"/api/pictures/{new.key}",
                "level_id": self.levels[1].id,
                "level": {
                    "id": self.levels[1].id,
                    "name": self.levels[1].name,
                    "label_en": self.levels[1].label_en,
                    "label_de": self.levels[1].label_de,
                    "required_experience": self.levels[1].required_experience,
                },
                "created_at": new.created_at.astimezone().isoformat(),
                "is_candidate": True,
            },
        )
        self.assertEqual((response.json[1]["profile_picture"], response.json[1]["level"]), (None, None))

    def test_a_picture_loads_without_signing_in_and_stays_in_the_browser(self):
        picture = add_picture(self.ana, "data:image/webp;base64,aGk=", 1)

        response = self.client.get(f"/api/pictures/{picture.key}")

        self.assertEqual((response.status_code, response.mimetype, response.data), (200, "image/webp", b"hi"))
        self.assertEqual(response.headers["Cache-Control"], "private, max-age=31536000, immutable")
        self.assertEqual(response.headers["X-Content-Type-Options"], "nosniff")
        self.assertEqual(self.client.get(f"/api/pictures/{picture.id}").status_code, 404)

    def test_no_answer_carries_or_reads_a_picture(self):
        session = self.make_session("s1", creator=self.ana)
        for user in (self.ana, self.ben):
            add_picture(user, f"data:image/png;base64,{'A' * 1_000_000}", 1)
            pan = self.make_pan(user, session, [self.make_ingredient(session, user.name)])
            PanPhotos().put(pan, PLAIN)
            db.session.add(Rating(rating=4, user_id=user.id, pan_id=pan.id, session_id=session.id))
            db.session.commit()

        history = f"/images/profile-picture-history/{self.ana.id}"
        for path in ("/stats", "/pans", f"/pans/{pan.id}", "/sessions/recap", "/achievements", "/auth/me", history):
            db.session.expire_all()
            with self.subTest(path=path), self.recorded_statements() as statements:
                query = {} if path.startswith("/pans/") else {"session_key": "s1"}
                response = self.call("GET", path, self.ana, query=query)
                self.assertEqual([s for s in statements if "pan_photo.content" in s], [])
                self.assertEqual(response.status_code, 200)
                self.assertLess(len(response.data), 100_000)

    def test_history_of_an_unknown_user_is_404(self):
        self.assertEqual(self.call("GET", "/images/profile-picture-history/999", self.ana).status_code, 404)
        self.assertEqual(self.call("GET", f"/images/profile-picture-history/{self.ana.id}").status_code, 401)

    def test_a_generated_profile_picture_as_json(self):
        level = self.levels[2]

        response = self.call("POST", "/images/generate-profile-picture", self.ana, body={"level_id": level.id})

        self.assertEqual(response.status_code, 200, response.json)
        newest = self.history(self.ana)[0]
        assert newest.profile_picture is not None
        self.assertEqual(self.client.get(newest.profile_picture).data, base64.b64decode(IMAGE))
        self.assertEqual(
            GeneratedPictureDto.model_validate(response.json),
            GeneratedPictureDto(
                id=newest.id,
                image_base64=IMAGE,
                mime_type="image/png",
                level_id=level.id,
                created_at=newest.created_at,
            ),
        )

    def test_a_failed_profile_picture_is_500(self):
        set_image_generator(FakeImageGenerator(image=None))

        response = self.call("POST", "/images/generate-profile-picture", self.ana, body={})

        self.assert_error(response, 500, "api_error_code.image_generation_failed", "Profile picture generation failed")

    def test_an_unknown_level_is_404(self):
        response = self.call("POST", "/images/generate-profile-picture", self.ana, body={"level_id": 999})

        self.assert_error(response, 404, "api_error_code.resource_not_found", "Level not found")
        self.assertEqual(self.fake.calls, [])

    def test_without_an_api_key_generation_is_unavailable(self):
        self.without_api_key()

        for path, body in (("/images/generate-profile-picture", {}), ("/images/generate-banana", {"prompt": "x"})):
            with self.subTest(path=path):
                response = self.call("POST", path, self.ana, body=body)
                self.assert_error(
                    response, 503, "api_error_code.image_generation_unavailable", "Image generation unavailable"
                )
                self.assertEqual(self.call("POST", path, body=body).status_code, 401)

    def test_clients_learn_whether_generation_is_available(self):
        response = self.call("GET", "/images/generation", self.ana)
        self.assertEqual((response.status_code, response.json), (200, {"available": True}))

        self.without_api_key()
        response = self.call("GET", "/images/generation", self.ana)
        self.assertEqual((response.status_code, response.json), (200, {"available": False}))
        self.assertEqual(self.call("GET", "/images/generation").status_code, 401)

    def test_a_picture_from_a_prompt_as_json(self):
        response = self.call("POST", "/images/generate-banana", self.ana, body={"prompt": "a banana"})

        self.assertEqual(response.status_code, 200, response.json)
        newest = self.history(self.ana)[0]
        self.assertEqual((newest.id, newest.level_id), (response.json["id"], self.ana.level_id))
        self.assertEqual((response.json["image_base64"], response.json["mime_type"]), (IMAGE, "image/png"))

    def test_generating_from_a_prompt_needs_one(self):
        for body in ({}, {"prompt": ""}):
            with self.subTest(body=body):
                response = self.call("POST", "/images/generate-banana", self.ana, body=body)
                self.assertEqual(response.status_code, 400)
                self.assertEqual([e["source"]["pointer"] for e in response.json["errors"]], ["/body/prompt"])
        set_image_generator(FakeImageGenerator(image=None))
        response = self.call("POST", "/images/generate-banana", self.ana, body={"prompt": "x"})
        self.assert_error(response, 500, "api_error_code.image_generation_failed", "No image generated")

    def test_a_generator_error_is_kept_from_the_client(self):
        set_image_generator(RaisingImageGenerator())

        with self.assertLogs("back.src.interactor.profile_pictures", "ERROR"):
            response = self.call("POST", "/images/generate-banana", self.ana, body={"prompt": "x"})

        self.assert_error(response, 500, "api_error_code.image_generation_failed", "Image generation failed")
        self.assertNotIn("sk-secret", response.get_data(as_text=True))

    def test_choosing_the_candidate(self):
        first = add_picture(self.ana, "/static/a.png", 10, candidate=True)
        second = add_picture(self.ana, "/static/b.png", 5)

        response = self.call("POST", f"/images/set-candidate-picture/{second.id}", self.ana)

        self.assertEqual((response.status_code, response.get_data()), (204, b""))
        self.assertEqual(
            [(e.id, e.is_candidate) for e in self.history(self.ana)], [(second.id, True), (first.id, False)]
        )

    def test_only_the_owner_chooses_the_candidate(self):
        picture = add_picture(self.ana, "/static/a.png", 10)

        self.assert_error(
            self.call("POST", f"/images/set-candidate-picture/{picture.id}", self.ben), 403, "api_error_code.forbidden"
        )
        self.assert_error(
            self.call("POST", "/images/set-candidate-picture/999", self.ana), 404, "api_error_code.resource_not_found"
        )
        self.assertEqual(self.call("POST", f"/images/set-candidate-picture/{picture.id}").status_code, 401)

    def test_a_guest_generates_nothing_and_is_offered_no_generation(self):
        guest = self.guest()

        for path, body in (("/images/generate-profile-picture", {}), ("/images/generate-banana", {"prompt": "x"})):
            with self.subTest(path=path):
                self.assert_error(self.call("POST", path, guest, body=body), 403, "api_error_code.forbidden")
        response = self.call("GET", "/images/generation", guest)
        self.assertEqual((response.status_code, response.json), (200, {"available": False}))
        self.assertEqual(self.fake.calls, [])

    def test_a_level_above_the_users_is_forbidden(self):
        response = self.call("POST", "/images/generate-profile-picture", self.ana, body={"level_id": self.levels[3].id})

        self.assert_error(response, 403, "api_error_code.forbidden")
        self.assertEqual(self.fake.calls, [])

    def test_both_endpoints_count_toward_one_limit_per_user(self):
        self.app.extensions["generation_limit"] = GenerationLimit(max_generations=3, window=timedelta(hours=1))
        for path, body in (
            ("/images/generate-profile-picture", {}),
            ("/images/generate-banana", {"prompt": "x"}),
            ("/images/generate-profile-picture", {}),
        ):
            self.assertEqual(self.call("POST", path, self.ana, body=body).status_code, 200)

        response = self.call("POST", "/images/generate-banana", self.ana, body={"prompt": "x"})

        self.assert_error(response, 429, "api_error_code.too_many_requests")
        self.assertIn("try again in 60 minutes", response.json["errors"][0]["detail"])
        self.assertEqual(len(self.fake.calls), 3)
        self.assertEqual(self.call("POST", "/images/generate-banana", self.ben, body={"prompt": "x"}).status_code, 200)

    def test_a_refused_or_failed_generation_leaves_the_limit_alone(self):
        self.app.extensions["generation_limit"] = GenerationLimit(max_generations=1, window=timedelta(hours=1))
        set_image_generator(FakeImageGenerator(image=None))
        failed = self.call("POST", "/images/generate-banana", self.ana, body={"prompt": "x"})
        set_image_generator(self.fake)
        refused = self.call("POST", "/images/generate-profile-picture", self.ana, body={"level_id": self.levels[3].id})
        self.assertEqual((failed.status_code, refused.status_code), (500, 403))

        response = self.call("POST", "/images/generate-banana", self.ana, body={"prompt": "x"})

        self.assertEqual(response.status_code, 200, response.json)
