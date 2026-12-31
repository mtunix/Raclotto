from unittest.mock import patch

import jwt

from back.src.auth.password import hash_password
from back.src.auth.throttle import MAX_WRONG_LINKS
from back.src.driver.database import db
from back.src.dto.auth import AuthResultDto, JoinLookupDto, JoinResultDto, TokenDto
from back.src.dto.user import MeDto
from back.src.entity.invite_token import InviteToken
from back.src.entity.profile_picture_history import ProfilePictureHistory
from back.src.entity.user import User, user_sessions
from back.src.repository.level_repository import LevelRepository
from back.test.pictures import PICTURE, data_url
from back.test.support import AppTest

PASSWORD = "secret"


class AuthTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana", experience_points=120)
        self.ana.email = "ana@example.com"
        self.ana.password = hash_password(PASSWORD)
        db.session.commit()
        self.levels = LevelRepository().all_ordered()

    def address_of_newest_picture(self) -> str:
        newest = db.session.query(ProfilePictureHistory).order_by(ProfilePictureHistory.id.desc()).first()
        assert newest is not None and newest.profile_picture == PICTURE
        return f"/api/pictures/{newest.key}"

    def pointers(self, response, status: int = 400) -> list:
        self.assertEqual(response.status_code, status, response.json)
        return [error["source"]["pointer"] for error in response.json["errors"]]

    def stored(self, user_id: int) -> User:
        db.session.expire_all()
        return db.session.get_one(User, user_id)

    def me_with(self, token: str):
        return self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})


class TestLogin(AuthTest):
    def login(self, name_or_email: str, password: str = PASSWORD):
        return self.call("POST", "/auth/login", body={"name_or_email": name_or_email, "password": password})

    def test_login_by_name_returns_a_token_and_the_user(self):
        response = self.login("ana")

        self.assertEqual(response.status_code, 200, response.json)
        result = AuthResultDto.model_validate(response.json)
        self.assertEqual(set(response.json["user"]), set(MeDto.model_fields))
        self.assertEqual((result.user.id, result.user.name, result.user.email), (self.ana.id, "ana", "ana@example.com"))
        self.assertEqual(self.me_with(result.token).json["id"], self.ana.id)

    def test_bad_credentials_are_401(self):
        response = self.login("ana", "wrong")

        self.assertEqual(response.status_code, 401, response.json)
        [error] = response.json["errors"]
        self.assertEqual((error["code"], error["title"]), ("api_error_code.invalid_token", "Invalid credentials"))

    def test_login_body_is_validated(self):
        self.assertEqual(self.pointers(self.login("ana", "")), ["/body/password"])
        legacy = self.call("POST", "/auth/login", body={"email": "ana", "password": PASSWORD})
        self.assertEqual(sorted(self.pointers(legacy)), ["/body/email", "/body/name_or_email"])

    def login_from(self, address: str, name_or_email: str, password: str = PASSWORD):
        return self.client.post(
            "/api/auth/login",
            json={"name_or_email": name_or_email, "password": password},
            environ_base={"REMOTE_ADDR": address},
        )

    def test_five_failures_pause_the_account_from_that_address(self):
        statuses = [self.login_from("10.0.0.1", "ana", "wrong").status_code for _ in range(5)]

        paused = self.login_from("10.0.0.1", "ANA")

        self.assertEqual(statuses, [401] * 5)
        self.assertEqual(paused.status_code, 429, paused.json)
        self.assertEqual(paused.json["errors"][0]["title"], "Too many attempts")
        self.assertEqual(self.login_from("10.0.0.2", "ana").status_code, 200)
        self.assertEqual(self.login_from("10.0.0.1", "ana@example.com").status_code, 200)

    def test_what_is_typed_around_a_name_makes_it_no_other_account(self):
        spellings = ("ana", "ana ", " ANA", "a\u200bna", "ana\u3164")
        statuses = [self.login_from("10.0.0.1", name, "wrong").status_code for name in spellings]

        self.assertEqual(statuses, [401] * 5)
        self.assertEqual(self.login_from("10.0.0.1", "ana\u200b\u200b").status_code, 429)

    def test_an_older_account_of_the_same_look_clears_no_failures(self):
        self.make_user("ana ").password = hash_password("hers-12345")
        db.session.commit()
        for _ in range(4):
            self.login_from("10.0.0.1", "ana", "wrong")

        self.assertEqual(self.login_from("10.0.0.1", "ana ", "hers-12345").status_code, 200)

        self.assertEqual(self.login_from("10.0.0.1", "ana", "wrong").status_code, 401)
        self.assertEqual(self.login_from("10.0.0.1", "ana").status_code, 429)

    def test_and_that_account_clears_none_of_an_older_one(self):
        self.make_user("ana ").password = hash_password("hers-12345")
        db.session.commit()
        for _ in range(4):
            self.login_from("10.0.0.1", "ana ", "wrong")

        self.assertEqual(self.login_from("10.0.0.1", "ana").status_code, 200)

        self.assertEqual(self.login_from("10.0.0.1", "ana ", "wrong").status_code, 401)
        self.assertEqual(self.login_from("10.0.0.1", "ana ", "hers-12345").status_code, 429)

    def test_a_login_forgets_the_failures_whatever_was_typed_around_the_name(self):
        typed = [("wrong", 401), ("wrong", 401), (PASSWORD, 200)] * 3
        for name in ("ana ", " ana@example.com"):
            with self.subTest(name):
                statuses = [self.login_from("10.0.0.1", name, password).status_code for password, _ in typed]
                self.assertEqual(statuses, [status for _, status in typed])

    def test_so_does_the_owner_of_a_name_from_before_names_were_cleaned(self):
        self.ana.name = "ana "
        db.session.commit()
        typed = [("wrong", 401), ("wrong", 401), (PASSWORD, 200)] * 3

        statuses = [self.login_from("10.0.0.1", "ana ", password).status_code for password, _ in typed]

        self.assertEqual(statuses, [status for _, status in typed])

    def test_a_login_by_email_forgets_the_failures_at_the_name_but_not_at_somebody_elses(self):
        ben = self.make_user("ben")
        ben.email, ben.password = "ana", hash_password("his-12345")
        db.session.commit()
        for _ in range(4):
            self.login_from("10.0.0.1", "ana", "wrong")

        self.assertEqual(self.login_from("10.0.0.1", "ben", "his-12345").status_code, 200)
        self.assertEqual(self.login_from("10.0.0.1", "ana", "wrong").status_code, 401)
        self.assertEqual(self.login_from("10.0.0.1", "ana").status_code, 429)

        self.assertEqual(self.login_from("10.0.0.1", "ana@example.com").status_code, 200)
        self.assertEqual(self.login_from("10.0.0.1", "ana").status_code, 200)

    def test_a_successful_login_forgets_the_failures(self):
        for _ in range(4):
            self.login_from("10.0.0.1", "ana", "wrong")
        self.assertEqual(self.login_from("10.0.0.1", "ana").status_code, 200)

        statuses = [self.login_from("10.0.0.1", "ana", "wrong").status_code for _ in range(4)]

        self.assertEqual(statuses, [401] * 4)
        self.assertEqual(self.login_from("10.0.0.1", "ana").status_code, 200)


class TestMe(AuthTest):
    def test_me_is_the_signed_in_user(self):
        db.session.add(ProfilePictureHistory(user_id=self.ana.id, profile_picture=PICTURE, key="anas-picture"))
        db.session.commit()

        response = self.call("GET", "/auth/me", self.ana)

        self.assertEqual(response.status_code, 200, response.json)
        me = MeDto.model_validate(response.json)
        self.assertEqual(set(response.json), set(MeDto.model_fields))
        self.assertEqual(
            (me.id, me.email, me.profile_picture, me.language),
            (self.ana.id, "ana@example.com", "/api/pictures/anas-picture", "de"),
        )
        self.assertEqual((me.meat, me.vegetarian, me.vegan, me.fish), (False, True, True, False))
        self.assertEqual(me.experience_points, 120)
        assert me.level is not None and me.next_level is not None
        self.assertEqual((me.level.id, me.next_level.id), (self.levels[1].id, self.levels[2].id))

    def test_me_requires_a_token(self):
        self.assertEqual(self.call("GET", "/auth/me").status_code, 401)

    def test_highest_level_has_no_next_level(self):
        top = self.make_user("top", experience_points=self.levels[-1].required_experience)

        me = MeDto.model_validate(self.call("GET", "/auth/me", top).json)

        assert me.level is not None
        self.assertEqual((me.level.id, me.next_level), (self.levels[-1].id, None))

    def test_a_user_without_level_is_shown_the_level_their_xp_reaches_without_writing_it(self):
        for xp, expected in ((0, self.levels[0]), (self.levels[2].required_experience, self.levels[2])):
            with self.subTest(xp=xp):
                user = self.make_user(f"old-{xp}", experience_points=xp)
                user.level_id = None
                db.session.commit()

                with self.recorded_writes() as writes:
                    me = self.call("GET", "/auth/me", user).json
                    profile = self.call("GET", f"/users/{user.id}", self.ana).json

                self.assertEqual((me["level"]["id"], profile["level"]["id"]), (expected.id, expected.id))
                self.assertEqual(me["next_level"], profile["next_level"])
                self.assertEqual(writes, [])
                self.assertIsNone(self.stored(user.id).level_id)

    def test_unknown_stored_language_falls_back_to_the_default(self):
        self.ana.language = "fr"
        db.session.commit()

        self.assertEqual(self.call("GET", "/auth/me", self.ana).json["language"], "de")


class TestUpdateMe(AuthTest):
    def update(self, body: dict, user=None):
        return self.call("PATCH", "/auth/me", self.ana if user is None else user, body=body)

    def reach(self, rank: int) -> None:
        level = self.levels[rank - 1]
        self.ana.experience_points, self.ana.level_id = level.required_experience, level.id
        db.session.commit()

    def test_update_returns_the_whole_user(self):
        response = self.update({"name": "ana b", "color": "#123456", "language": "en", "border_effect": "none"})

        self.assertEqual(response.status_code, 200, response.json)
        me = MeDto.model_validate(response.json)
        self.assertEqual((me.name, me.color, me.language, me.border_effect), ("ana b", "#123456", "en", "none"))
        assert me.level is not None
        self.assertEqual(me.level.id, self.levels[1].id)
        stored = self.stored(self.ana.id)
        self.assertEqual(
            (stored.name, stored.color, stored.language, stored.border_effect), ("ana b", "#123456", "en", "none")
        )

    def test_whoever_avoids_an_allergen_never_rolls_it(self):
        session = self.make_session("s1", creator=self.ana)
        for allergen in ("nuts", "egg", "shellfish"):
            with self.subTest(allergen):
                self.assertFalse(self.update({allergen: False}).json[allergen])
                self.assertFalse(self.call("GET", "/auth/me", self.ana).json[allergen])
                for ingredient in session.ingredients:
                    ingredient.available = False
                setattr(self.make_ingredient(session, "Sauce", allergens_checked=True), allergen, True)
                self.make_ingredient(session, "Leek", allergens_checked=True)

                rolled = self.call(
                    "POST", "/pans/generate", self.ana, body={"num_fill": 2}, query={"session_key": session.key}
                )

                self.assertEqual([i["name"] for i in rolled.json["pan"]["ingredients"]], ["Leek"])
                self.update({allergen: True})

    def test_the_notice_about_new_allergens_stays_until_they_settle_it(self):
        self.ana.allergen_notice_due = True
        db.session.commit()
        # Also what a page from before the update sends.
        self.assertTrue(self.update({"meat": True}).json["allergen_notice_due"])
        self.assertEqual(self.pointers(self.update({"allergen_notice_due": True})), ["/body/allergen_notice_due"])

        self.assertFalse(self.update({"allergen_notice_due": False}).json["allergen_notice_due"])

        self.assertFalse(self.call("GET", "/auth/me", self.ana).json["allergen_notice_due"])

    def test_a_new_account_gets_no_notice_about_new_allergens(self):
        invite = self.make_invite(self.ana)
        registered = self.call(
            "POST",
            "/auth/register",
            body={"token": invite.token, "email": "eve@example.com", "name": "eve", "password": "eve-secret"},
        )
        session = self.make_session(creator=self.ana)
        joined = self.call("POST", "/auth/join", body={"join_code": session.join_code, "name": "gus"})

        self.assertFalse(registered.json["user"]["allergen_notice_due"])
        self.assertFalse(joined.json["user"]["allergen_notice_due"])

    def test_omitted_fields_stay(self):
        self.update({"language": "en"})

        stored = self.stored(self.ana.id)
        self.assertEqual((stored.name, stored.border_style, stored.language), ("ana", "solid", "en"))

    def test_border_style_texture_and_language_must_be_offered(self):
        self.reach(len(self.levels))
        self.assertEqual(self.pointers(self.update({"border_style": "ridge"})), ["/body/border_style"])
        self.assertEqual(self.pointers(self.update({"border_texture": "crispy"})), ["/body/border_texture"])
        self.assertEqual(self.pointers(self.update({"language": "fr"})), ["/body/language"])
        self.assertEqual(self.pointers(self.update({"border_style": None})), ["/body/border_style"])

        self.update({"border_texture": "cheese"})
        self.assertEqual(self.update({"border_texture": None}).json["border_texture"], None)
        self.assertIsNone(self.stored(self.ana.id).border_texture)

    def test_a_locked_frame_option_is_forbidden(self):
        response = self.update({"border_effect": "glow"})

        self.assertEqual(response.status_code, 403, response.json)
        self.assertEqual(response.json["errors"][0]["code"], "api_error_code.frame_locked")

    def test_an_unlocked_frame_option_is_worn(self):
        self.reach(7)

        response = self.update({"border_style": "double", "border_texture": "bread", "border_effect": "glow"})

        self.assertEqual(response.status_code, 200, response.json)
        me = MeDto.model_validate(response.json)
        self.assertEqual((me.border_style, me.border_texture, me.border_effect), ("double", "bread", "glow"))

    def test_body_must_change_something_known(self):
        self.assertEqual(self.pointers(self.update({})), ["/body"])
        self.assertEqual(self.pointers(self.update({"password": "new"})), ["/body/password"])
        self.assertEqual(self.pointers(self.update({"name": ""})), ["/body/name"])
        self.assertEqual(self.pointers(self.update({"name": None})), ["/body/name"])

    def test_an_invalid_body_without_token_is_401(self):
        self.assertEqual(self.call("PATCH", "/auth/me", body={"border_style": "ridge"}).status_code, 401)

    def test_a_rejected_update_writes_no_picture(self):
        response = self.update({"profile_picture": PICTURE, "border_style": "ridge"})

        self.assertEqual(response.status_code, 400)
        self.assertEqual(db.session.query(ProfilePictureHistory).count(), 0)

    def test_a_taken_name_changes_nothing(self):
        self.make_user("ben")

        response = self.update({"name": "ben", "profile_picture": PICTURE, "color": "#000000"})

        self.assertEqual(response.status_code, 409, response.json)
        [error] = response.json["errors"]
        # The database's message (table, column, statement) stays out of the response.
        self.assertEqual(
            (error["code"], error["detail"]), ("api_error_code.conflict", "The change conflicts with existing data")
        )
        stored = self.stored(self.ana.id)
        self.assertEqual((stored.name, stored.color), ("ana", None))
        self.assertEqual(db.session.query(ProfilePictureHistory).count(), 0)


class TestCardFrames(AuthTest):
    def test_lists_every_option_with_what_unlocks_it(self):
        response = self.call("GET", "/auth/me/frames", self.ana)

        self.assertEqual(response.status_code, 200, response.json)
        options = {(option["slot"], option["value"]): option for option in response.json}
        self.assertEqual(
            options[("style", "solid")],
            {"slot": "style", "value": "solid", "unlocked": True, "level": None, "achievement": None, "season": None},
        )
        glow = options[("effect", "glow")]
        self.assertEqual((glow["unlocked"], glow["level"]["id"]), (False, self.levels[6].id))
        self.assertEqual(options[("texture", "sparkle")]["achievement"], "pantastic")
        self.assertEqual(options[("texture", "frost")]["season"], "winter")

    def test_needs_a_signed_in_user(self):
        self.assertEqual(self.client.get("/api/auth/me/frames").status_code, 401)


class TestChangePassword(AuthTest):
    def login(self, password: str):
        return self.call("POST", "/auth/login", body={"name_or_email": "ana", "password": password})

    def change(self, current: str, new: str, user: User | None = None):
        return self.call(
            "POST", "/auth/password", user or self.ana, body={"current_password": current, "new_password": new}
        )

    def test_this_device_gets_a_new_token_and_other_devices_are_signed_out(self):
        other_device = self.login(PASSWORD).json

        response = self.change(PASSWORD, "much-longer")

        self.assertEqual(response.status_code, 200, response.json)
        self.assertEqual(self.me_with(TokenDto.model_validate(response.json).token).status_code, 200)
        self.assertEqual(self.me_with(other_device["token"]).status_code, 401)
        self.assertEqual(self.login("much-longer").status_code, 200)

    def test_a_wrong_current_password_is_400(self):
        response = self.change("wrong", "much-longer")

        self.assertEqual(response.status_code, 400, response.json)
        [error] = response.json["errors"]
        self.assertEqual((error["code"], error["title"]), ("api_error_code.incorrect_parameters", "Wrong password"))

    def test_the_new_password_needs_eight_characters(self):
        self.assertEqual(self.pointers(self.change(PASSWORD, "short")), ["/body/new_password"])

    def test_tokens_without_a_version_count_as_the_first(self):
        legacy = jwt.encode({"user_id": self.ana.id, "exp": 4102444800}, self.app.config["JWT_SECRET_KEY"])

        self.assertEqual(self.me_with(legacy).status_code, 200)
        self.change(PASSWORD, "much-longer")
        self.assertEqual(self.me_with(legacy).status_code, 401)


class TestRefresh(AuthTest):
    def test_refresh_issues_a_working_token(self):
        response = self.call("POST", "/auth/refresh", self.ana)

        self.assertEqual(response.status_code, 200, response.json)
        token = TokenDto.model_validate(response.json).token
        self.assertEqual(self.me_with(token).json["id"], self.ana.id)

    def test_refresh_requires_a_token(self):
        self.assertEqual(self.call("POST", "/auth/refresh").status_code, 401)


class TestRegister(AuthTest):
    def register(self, invite: InviteToken, **overrides):
        body = {"token": invite.token, "email": "ben@example.com", "name": "ben", "password": "pw-12345", **overrides}
        return self.call("POST", "/auth/register", body=body)

    def errors(self, response) -> list:
        self.assertEqual(response.status_code, 400, response.json)
        return response.json["errors"]

    def test_register_signs_the_new_user_in(self):
        invite = self.make_invite(self.ana)

        response = self.register(invite, profile_picture=PICTURE)

        self.assertEqual(response.status_code, 200, response.json)
        result = AuthResultDto.model_validate(response.json)
        self.assertEqual(set(response.json["user"]), set(MeDto.model_fields))
        self.assertEqual(
            (result.user.name, result.user.email, result.user.profile_picture),
            ("ben", "ben@example.com", self.address_of_newest_picture()),
        )
        assert result.user.level is not None and result.user.next_level is not None
        self.assertEqual((result.user.level.id, result.user.next_level.id), (self.levels[0].id, self.levels[1].id))
        self.assertEqual(self.me_with(result.token).json["id"], result.user.id)
        db.session.expire_all()
        self.assertTrue(db.session.get_one(InviteToken, invite.id).is_used)

    def test_register_takes_the_diet(self):
        user = self.register(self.make_invite(self.ana), shellfish=False, fish=True).json["user"]

        self.assertEqual((user["shellfish"], user["fish"], user["nuts"]), (False, True, True))
        self.assertFalse(self.stored(user["id"]).shellfish)

    def test_unusable_invites_are_rejected(self):
        used = self.make_invite(self.ana, used=True)

        for token in (used.token, "nope"):
            with self.subTest(token=token):
                [error] = self.errors(self.register(used, token=token))
                self.assertEqual(
                    (error["code"], error["title"]), ("api_error_code.invalid_token", "Invalid invite token")
                )

    def test_a_taken_name_is_rejected(self):
        [error] = self.errors(self.register(self.make_invite(self.ana), name="ana"))

        self.assertEqual(
            (error["code"], error["title"]), ("api_error_code.incorrect_parameters", "User already exists")
        )

    def test_register_body_is_validated(self):
        invite = self.make_invite(self.ana)

        self.assertEqual(self.pointers(self.register(invite, password="")), ["/body/password"])
        self.assertEqual(self.pointers(self.register(invite, password="7 chars")), ["/body/password"])
        self.assertEqual(
            self.pointers(self.call("POST", "/auth/register", body={})),
            ["/body/token", "/body/name", "/body/password"],
        )


class TestInviteLookup(AuthTest):
    def test_lookup_shows_when_the_invite_expires(self):
        invite = self.make_invite(self.ana)

        response = self.call("GET", f"/auth/invite/{invite.token}")

        self.assertEqual(response.status_code, 200, response.json)
        self.assertEqual(set(response.json), {"expires_at"})

    def test_unusable_invites_are_400(self):
        used = self.make_invite(self.ana, used=True)

        for token in (used.token, "nope"):
            with self.subTest(token=token):
                response = self.call("GET", f"/auth/invite/{token}")
                self.assertEqual(response.status_code, 400, response.json)
                self.assertEqual(response.json["errors"][0]["title"], "Invalid invite token")


class TestInviteGuessing(AuthTest):
    def lookup_from(self, address: str, token: str):
        return self.client.get(f"/api/auth/invite/{token}", environ_base={"REMOTE_ADDR": address})

    def register_from(self, address: str, token: str, email: str = "ben@example.com"):
        body = {"token": token, "email": email, "name": "ben", "password": "pw-12345"}
        return self.client.post("/api/auth/register", json=body, environ_base={"REMOTE_ADDR": address})

    def test_a_few_wrong_links_stop_nobody_at_the_table(self):
        """Everybody on the host's network has the same address."""
        session = self.make_session("s1", creator=self.ana)
        address = {"REMOTE_ADDR": "10.0.0.1"}
        for _ in range(MAX_WRONG_LINKS):
            self.lookup_from("10.0.0.1", "nope")
        for _ in range(MAX_WRONG_LINKS - 1):
            self.client.get("/api/auth/join/nope", environ_base=address)

        response = self.client.get(f"/api/auth/join/{session.join_code}", environ_base=address)

        self.assertGreaterEqual(MAX_WRONG_LINKS, 30)
        self.assertEqual(response.status_code, 200, response.json)

    def test_many_wrong_tokens_pause_lookup_and_registration_from_that_address(self):
        invite = self.make_invite(self.ana)
        statuses = [self.lookup_from("10.0.0.1", "nope").status_code for _ in range(MAX_WRONG_LINKS - 2)]
        statuses += [self.register_from("10.0.0.1", "nope").status_code for _ in range(2)]

        lookup, register = self.lookup_from("10.0.0.1", invite.token), self.register_from("10.0.0.1", invite.token)

        self.assertEqual(statuses, [400] * MAX_WRONG_LINKS)
        self.assertEqual((lookup.status_code, register.status_code), (429, 429), (lookup.json, register.json))
        self.assertEqual(register.json["errors"][0]["code"], "api_error_code.too_many_requests")
        self.assertEqual(self.lookup_from("10.0.0.2", invite.token).status_code, 200)

    def test_a_wrong_token_or_code_counts_whatever_picture_comes_with_it(self):
        """Cleaning one takes a while, so nobody gets it done without an invite or a session's code."""
        code = self.make_session("s1", creator=self.ana).join_code
        person = {"name": "ben", "profile_picture": data_url(b"no picture")}
        for path, wrong, right in (
            ("/register", {"token": "nope", "password": "pw-12345"}, {"token": self.make_invite(self.ana).token}),
            ("/join", {"join_code": "nope"}, {"join_code": code}),
        ):
            with self.subTest(path):

                def send(body: dict, path: str = path):
                    return self.client.post(
                        f"/api/auth{path}", json=person | body, environ_base={"REMOTE_ADDR": f"10.0.0.1{path}"}
                    )

                with patch("back.src.interactor.accounts.ProfilePictures.clean") as clean:
                    refused = [send(wrong) for _ in range(MAX_WRONG_LINKS)]
                clean.assert_not_called()
                self.assertEqual(
                    [(r.status_code, r.json["errors"][0]["code"]) for r in refused],
                    [(400, "api_error_code.invalid_token")] * MAX_WRONG_LINKS,
                )
                self.assertEqual(send(wrong | right).status_code, 429)

    def test_a_taken_name_is_not_a_guess(self):
        for _ in range(MAX_WRONG_LINKS):
            self.register_from("10.0.0.1", self.make_invite(self.ana).token, email="ana@example.com")

        self.assertEqual(self.register_from("10.0.0.1", self.make_invite(self.ana).token).status_code, 200)


class TestGuestJoin(AuthTest):
    def setUp(self):
        super().setUp()
        self.session = self.make_session("s1", creator=self.ana)

    def join(self, **overrides):
        return self.call("POST", "/auth/join", body={"join_code": self.session.join_code, "name": "ben", **overrides})

    def test_lookup_names_the_session(self):
        response = self.call("GET", f"/auth/join/{self.session.join_code}")

        self.assertEqual(response.status_code, 200, response.json)
        self.assertEqual(
            JoinLookupDto.model_validate(response.json),
            JoinLookupDto(session_id=self.session.id, session_name="s1", active=True),
        )
        self.assertEqual(self.call("GET", "/auth/join/nope").status_code, 400)

    def test_a_guest_joins_with_a_name_and_is_signed_in_as_a_member(self):
        response = self.join(profile_picture=PICTURE)

        self.assertEqual(response.status_code, 200, response.json)
        result = JoinResultDto.model_validate(response.json)
        self.assertEqual((result.session.id, result.user.name, result.user.is_guest), (self.session.id, "ben", True))
        self.assertEqual(result.user.profile_picture, self.address_of_newest_picture())
        self.assertEqual(self.me_with(result.token).json["is_guest"], True)
        db.session.expire_all()
        members = db.session.query(user_sessions.c.user_id).filter_by(session_id=self.session.id).all()
        self.assertIn((result.user.id,), members)

    def test_the_diet_is_theirs_from_the_first_request_on(self):
        joined = self.join(nuts=False, meat=True, vegetarian=False).json["user"]
        self.assertEqual(
            (joined["nuts"], joined["egg"], joined["meat"], joined["vegetarian"]), (False, True, True, True)
        )
        stored = self.stored(joined["id"])
        self.assertEqual((stored.nuts, stored.vegetarian), (False, True))

        self.assertTrue(self.join(name="cleo").json["user"]["nuts"])
        self.assertEqual(self.pointers(self.join(name="dan", nuts=None)), ["/body/nuts"])

    def test_names_nobody_can_tell_apart_are_one_person(self):
        self.assertEqual(self.join(name=" b\u200ben ").json["user"]["name"], "ben")

        for name in ("ben", "ben ", "b\u200ben", "\tben"):
            with self.subTest(name=ascii(name)):
                self.assertEqual(self.join(name=name).status_code, 400)
        for name in ("   ", "\u200b"):
            with self.subTest(name=ascii(name)):
                self.assertEqual(self.pointers(self.join(name=name)), ["/body/name"])

    def test_a_taken_name_unknown_code_or_closed_session_is_refused(self):
        taken, unknown = self.join(name="ana"), self.join(join_code="nope")
        self.session.active = False
        db.session.commit()
        closed = self.join()

        self.assertEqual(
            [(r.status_code, r.json["errors"][0]["code"]) for r in (taken, unknown, closed)],
            [
                (400, "api_error_code.incorrect_parameters"),
                (400, "api_error_code.invalid_token"),
                (409, "api_error_code.session_closed"),
            ],
        )

    def test_many_wrong_codes_pause_the_address(self):
        for _ in range(MAX_WRONG_LINKS):
            self.client.get("/api/auth/join/nope", environ_base={"REMOTE_ADDR": "10.0.0.1"})

        response = self.client.get(f"/api/auth/join/{self.session.join_code}", environ_base={"REMOTE_ADDR": "10.0.0.1"})

        self.assertEqual(response.status_code, 429, response.json)

    def test_joining_again_after_a_lost_answer_is_the_same_guest_with_the_diet_stated_last(self):
        first = self.join(join_id="a-join-of-the-test", nuts=True).json

        again = self.join(join_id="a-join-of-the-test", nuts=False)

        self.assertEqual(again.status_code, 200, again.json)
        self.assertEqual((again.json["user"]["id"], again.json["user"]["nuts"]), (first["user"]["id"], False))
        self.assertEqual(self.me_with(again.json["token"]).json["name"], "ben")
        self.assertEqual(db.session.query(User).filter_by(name="ben").count(), 1)

    def test_nobody_becomes_a_guest_without_the_id_they_joined_with(self):
        guest = self.stored(self.join(join_id="a-join-of-the-test").json["user"]["id"])
        cleo = self.join(name="cleo")
        self.assertEqual(cleo.status_code, 200, cleo.json)

        for body in ({}, {"join_id": "another-id-of-the-test"}, {"name": "cleo", "join_id": "a-join-of-the-test"}):
            with self.subTest(body):
                self.assertEqual(self.join(**body).status_code, 400)
        self.call("POST", "/auth/claim", guest, body={"password": "pw-12345"})
        self.assertEqual(self.join(join_id="a-join-of-the-test").status_code, 400)

    def test_a_guest_may_not_invite(self):
        guest = self.stored(JoinResultDto.model_validate(self.join().json).user.id)

        response = self.call("POST", "/invites", guest)

        self.assertEqual(response.status_code, 403, response.json)


class TestClaim(AuthTest):
    def guest(self) -> User:
        session = self.make_session("s1", creator=self.ana)
        joined = self.call("POST", "/auth/join", body={"join_code": session.join_code, "name": "ben"})
        return self.stored(joined.json["user"]["id"])

    def test_a_claimed_guest_is_no_guest_and_signs_in(self):
        guest = self.guest()

        response = self.call("POST", "/auth/claim", guest, body={"password": "pw-12345", "email": "ben@example.com"})

        self.assertEqual(response.status_code, 200, response.json)
        me = MeDto.model_validate(response.json)
        self.assertEqual((me.is_guest, me.email), (False, "ben@example.com"))
        signed_in = self.call("POST", "/auth/login", body={"name_or_email": "ben", "password": "pw-12345"})
        self.assertEqual(signed_in.status_code, 200, signed_in.json)

    def test_a_taken_email_is_400_a_non_guest_409_and_the_password_validated(self):
        guest = self.guest()

        taken = self.call("POST", "/auth/claim", guest, body={"password": "pw-12345", "email": "ana@example.com"})
        not_a_guest = self.call("POST", "/auth/claim", self.ana, body={"password": "pw-12345"})
        short = self.call("POST", "/auth/claim", guest, body={"password": "short"})

        self.assertEqual(
            [(r.status_code, r.json["errors"][0]["code"]) for r in (taken, not_a_guest)],
            [(400, "api_error_code.incorrect_parameters"), (409, "api_error_code.conflict")],
        )
        self.assertEqual(self.pointers(short), ["/body/password"])
        self.assertEqual(self.call("POST", "/auth/claim", body={"password": "pw-12345"}).status_code, 401)
