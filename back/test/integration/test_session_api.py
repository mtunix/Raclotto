from datetime import datetime

from sqlalchemy import func, select, text

from back.src.driver.database import db
from back.src.dto.ingredient import IngredientDto
from back.src.dto.pan import PanDto
from back.src.dto.personal_recap import FavoritePanDto, IngredientPairDto, PersonalRecapDto
from back.src.dto.session import SessionDto
from back.src.dto.session_recap import BoldestPanDto, IngredientUsageDto, ParticipantRecapDto, SessionRecapDto
from back.src.dto.user import UserSummaryDto
from back.src.entity.achievement import AchievementKey
from back.src.entity.event import Event
from back.src.entity.ingredient import IngredientType
from back.src.entity.pan import Pan
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.rating import Rating
from back.src.entity.user import User, user_sessions
from back.src.interactor.accounts import Accounts
from back.src.interactor.diet import CATEGORIES, SUBSTANCES
from back.src.interactor.levels import Levels
from back.src.interactor.pan_roll import RollOptions
from back.src.interactor.parties import Parties
from back.src.interactor.permissions import Permissions
from back.src.interactor.rounds import Rounds
from back.src.interactor.sessions import Sessions
from back.test.support import AppTest


class SessionApiTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana", meat=True)
        self.ben = self.make_user("ben", meat=True)

    def pointers(self, response) -> list:
        self.assertEqual(response.status_code, 400, response.json)
        return [error["source"]["pointer"] for error in response.json["errors"]]

    def stored(self, session_id: int) -> RaclottoSession:
        db.session.expire_all()
        return db.session.get_one(RaclottoSession, session_id)

    def closed(self, key: str) -> RaclottoSession:
        session = self.make_session(key, creator=self.ana)
        session.active = False
        db.session.commit()
        return session


class TestCreateSession(SessionApiTest):
    def test_create_returns_the_session_and_the_creator_joins_it(self):
        response = self.call("POST", "/sessions", self.ana, body={"name": "Friday"})

        self.assertEqual(response.status_code, 200, response.json)
        self.assertEqual(set(response.json), set(SessionDto.model_fields))
        session = SessionDto.model_validate(response.json)
        self.assertEqual((session.name, session.active), ("Friday", True))
        self.assertEqual((session.may_manage, session.may_delete), (True, True))
        self.assertTrue(session.key)
        self.assertEqual(response.json["timestamp"], session.timestamp.isoformat())
        members = db.session.execute(user_sessions.select().where(user_sessions.c.session_id == session.id)).all()
        self.assertEqual([m.user_id for m in members], [self.ana.id])

    def test_creating_a_session_unlocks_local_host_for_its_creator(self):
        self.call("POST", "/sessions", self.ana, body={"name": "Friday"})

        db.session.expire_all()
        ana, ben = db.session.get_one(User, self.ana.id), db.session.get_one(User, self.ben.id)
        self.assertEqual([a.key for a in ana.achievements], [AchievementKey.local_host])
        self.assertEqual(ben.achievements, [])

    def test_a_session_without_a_key_gets_a_generated_one(self):
        session = RaclottoSession(name="Friday")
        db.session.add(session)
        db.session.commit()

        self.assertIsInstance(self.stored(session.id).key, str)

    def test_create_needs_a_name_and_a_token(self):
        self.assertEqual(self.pointers(self.call("POST", "/sessions", self.ana, body={"name": ""})), ["/body/name"])
        self.assertEqual(self.pointers(self.call("POST", "/sessions", self.ana, body={})), ["/body/name"])
        self.assertEqual(self.call("POST", "/sessions", body={"name": "Friday"}).status_code, 401)
        self.assertEqual(db.session.query(RaclottoSession).count(), 0)


class TestReadSessions(SessionApiTest):
    def test_list_shows_active_sessions_unless_asked_for_all(self):
        open_ = self.make_session("open")
        closed = self.closed("closed")

        active = self.call("GET", "/sessions", self.ben)
        every = self.call("GET", "/sessions", self.ben, query={"include_inactive": "true"})

        self.assertEqual([s["id"] for s in active.json], [open_.id])
        self.assertEqual(sorted(s["id"] for s in every.json), [open_.id, closed.id])
        self.assertEqual(
            self.pointers(self.call("GET", "/sessions", self.ben, query={"include_inactive": "maybe"})),
            ["/query/include_inactive"],
        )
        self.assertEqual(self.call("GET", "/sessions").status_code, 401)

    def test_get_by_id_and_by_key(self):
        session = self.make_session("s1", creator=self.ana)

        by_id = self.call("GET", f"/sessions/{session.id}", self.ana)
        by_key = self.call("GET", "/sessions/by-key", self.ana, query={"session_key": "s1"})

        self.assertEqual(by_id.status_code, 200, by_id.json)
        self.assertEqual(by_id.json, by_key.json)
        self.assertEqual((by_id.json["key"], by_id.json["may_manage"]), ("s1", True))

    def test_unknown_sessions_are_404(self):
        self.assertEqual(self.call("GET", "/sessions/999", self.ana).status_code, 404)
        missing = self.call("GET", "/sessions/by-key", self.ana, query={"session_key": "nope"})
        self.assertEqual((missing.status_code, missing.json["errors"][0]["title"]), (404, "Session not found"))

    def test_by_key_needs_the_key(self):
        self.assertEqual(self.pointers(self.call("GET", "/sessions/by-key", self.ana)), ["/query/session_key"])


class TestJoinCode(SessionApiTest):
    """A session's join code goes only to its members and admins; everyone else reads null."""

    def setUp(self):
        super().setUp()
        self.root = self.make_user("root", is_admin=True)
        self.session = Sessions().create(self.ana, "Friday")
        db.session.commit()

    def carried(self, method: str, path: str, user: User, **kwargs) -> dict:
        response = self.call(method, path, user, **kwargs)
        self.assertEqual(response.status_code, 200, response.json)
        return response.json

    def read(self, user: User) -> dict[str, str | None]:
        by_key = {"session_key": self.session.key}
        return {
            "list": self.carried("GET", "/sessions", user)[0]["join_code"],
            "get": self.carried("GET", f"/sessions/{self.session.id}", user)["join_code"],
            "by key": self.carried("GET", "/sessions/by-key", user, query=by_key)["join_code"],
            "recap": self.carried("GET", "/sessions/recap", user, query=by_key)["session"]["join_code"],
            "my recap": self.carried("GET", "/sessions/recap/me", user, query=by_key)["session"]["join_code"],
        }

    def changed(self, user: User) -> dict[str, str | None]:
        key = {"key": self.session.key}
        return {
            "rename": self.carried("PATCH", f"/sessions/{self.session.id}", user, body={"name": "Friday"})["join_code"],
            "close": self.carried("POST", "/sessions/close", user, body=key)["join_code"],
            "reactivate": self.carried("POST", "/sessions/reactivate", user, body=key)["join_code"],
        }

    def test_its_creator_and_an_admin_get_the_code_in_every_response(self):
        for user in (self.ana, self.root):
            with self.subTest(user=user.name):
                codes = self.read(user) | self.changed(user)
                self.assertEqual(set(codes.values()), {self.session.join_code}, codes)

    def test_a_member_gets_the_code_and_a_non_member_null(self):
        self.assertEqual(set(self.read(self.ben).values()), {None})

        Sessions().join(self.ben, self.session)
        db.session.commit()

        self.assertEqual(set(self.read(self.ben).values()), {self.session.join_code})

    def test_creating_a_session_returns_its_code(self):
        created = self.carried("POST", "/sessions", self.ben, body={"name": "Saturday"})

        self.assertEqual(created["join_code"], self.stored(created["id"]).join_code)

    def test_a_guest_gets_only_their_own_sessions_code_in_the_list(self):
        other = Sessions().create(self.ben, "Saturday")
        db.session.commit()
        joined = self.call("POST", "/auth/join", body={"join_code": other.join_code, "name": "eve"})
        guest = db.session.get_one(User, joined.json["user"]["id"])

        listed = self.carried("GET", "/sessions", guest, query={"include_inactive": "true"})

        self.assertEqual(joined.json["session"]["join_code"], other.join_code)
        self.assertEqual(
            {session["id"]: session["join_code"] for session in listed},
            {self.session.id: None, other.id: other.join_code},
        )


class TestSessionRecap(SessionApiTest):
    def test_the_recap_as_json(self):
        session = self.make_session("s1", creator=self.ana)
        chili = self.make_ingredient(session, "Chili", spicy=2, wildcard=True)
        plain = self.make_pan(self.ana, session, [chili], minutes_ago=10)
        bold = self.make_pan(self.ben, session, [chili, self.make_ingredient(session, "Leek")], minutes_ago=5)
        for pan, rater, stars in ((plain, self.ben, 5), (bold, self.ana, 2)):
            db.session.add(Rating(rating=stars, user_id=rater.id, pan_id=pan.id, session_id=session.id))
        db.session.commit()

        response = self.call("GET", "/sessions/recap", self.ana, query={"session_key": "s1"})

        self.assertEqual(response.status_code, 200, response.json)
        self.assertEqual(set(response.json), set(SessionRecapDto.model_fields))
        recap = SessionRecapDto.model_validate(response.json)
        db.session.expire_all()
        viewer = Permissions(self.ana)
        bold_dto, xp = PanDto.of(bold, self.ben, viewer), Levels().xp_for(bold)
        self.assertEqual(recap.session, SessionDto.of(session, viewer))
        self.assertEqual((recap.pan_count, recap.rating_count), (2, 2))
        self.assertEqual(response.json["last_pan_at"], bold.timestamp.astimezone().isoformat())
        self.assertEqual((recap.best_pan, recap.worst_pan), (PanDto.of(plain, self.ana, viewer), bold_dto))
        self.assertEqual(recap.boldest_pan, BoldestPanDto(pan=bold_dto, xp=xp))
        self.assertEqual(
            recap.favorite_ingredient, IngredientUsageDto(ingredient=IngredientDto.model_validate(chili), pan_count=2)
        )
        self.assertEqual(
            recap.participants[0],
            ParticipantRecapDto(
                user=UserSummaryDto.of(self.ben), pan_count=1, xp=xp, average_rating=2.0, ratings_given=1
            ),
        )

    def test_the_recap_needs_a_known_session_and_auth(self):
        missing = self.call("GET", "/sessions/recap", self.ana, query={"session_key": "nope"})
        self.assertEqual(
            (missing.status_code, missing.json["errors"][0]["code"]), (404, "api_error_code.resource_not_found")
        )
        self.assertEqual(self.pointers(self.call("GET", "/sessions/recap", self.ana)), ["/query/session_key"])
        self.assertEqual(self.call("GET", "/sessions/recap", query={"session_key": "nope"}).status_code, 401)


class TestMyRecap(SessionApiTest):
    def setUp(self):
        super().setUp()
        self.session = self.make_session("s1", creator=self.ana)
        self.leek, self.corn = (self.make_ingredient(self.session, name) for name in ("Leek", "Corn"))
        self.pans = [self.make_pan(self.ana, self.session, [self.leek, self.corn], minutes_ago=m) for m in (9, 5)]

    def mine(self, user: User, **query: object):
        return self.call("GET", "/sessions/recap/me", user, query={"session_key": "s1", **query})

    def test_my_recap_as_json(self):
        first, second = self.pans
        db.session.add(Rating(rating=4.5, user_id=self.ana.id, pan_id=second.id, session_id=self.session.id))
        db.session.commit()

        response = self.mine(self.ana)

        self.assertEqual(response.status_code, 200, response.json)
        self.assertEqual(set(response.json), set(PersonalRecapDto.model_fields))
        recap = PersonalRecapDto.model_validate(response.json)
        db.session.expire_all()
        leek, corn = (IngredientDto.model_validate(ingredient) for ingredient in (self.leek, self.corn))
        viewer = Permissions(self.ana)
        first_dto, second_dto = (PanDto.of(pan, self.ana, viewer) for pan in (first, second))
        self.assertEqual(recap.session, SessionDto.of(self.session, viewer))
        self.assertEqual((recap.pan_count, recap.place, recap.participant_count), (2, 1, 1))
        self.assertEqual((recap.xp, recap.ingredient_count), (sum(map(Levels().xp_for, self.pans)), 2))
        self.assertEqual((recap.first_pan, recap.largest_pan), (first_dto, first_dto))
        self.assertEqual(recap.favorite_pan, FavoritePanDto(pan=second_dto, stars=4.5))
        self.assertEqual(recap.pair, IngredientPairDto(first=leek, second=corn, pan_count=2))
        self.assertEqual(
            recap.top_ingredients, [IngredientUsageDto(ingredient=used, pan_count=2) for used in (leek, corn)]
        )
        self.assertEqual((recap.cheese_pan_count, recap.golden_pan_count, recap.ratings_given), (0, 0, 1))

    def test_everybody_gets_only_their_own_of_an_open_and_a_closed_session(self):
        for active in (True, False):
            self.session.active = active
            db.session.commit()
            with self.subTest(active=active):
                self.assertEqual(self.mine(self.ana).json["pan_count"], 2)
                nothing = self.mine(self.ben)
                self.assertEqual((nothing.status_code, nothing.json["pan_count"]), (200, 0))
                self.assertEqual((nothing.json["first_pan"], nothing.json["top_ingredients"]), (None, []))

    def test_nobody_can_ask_for_somebody_elses(self):
        root = self.make_user("root", is_admin=True)

        self.assertEqual(self.pointers(self.mine(root, user_id=self.ana.id)), ["/query/user_id"])
        self.assertEqual(self.mine(root).json["pan_count"], 0)

    def test_my_recap_needs_a_known_session_and_auth(self):
        missing = self.call("GET", "/sessions/recap/me", self.ana, query={"session_key": "nope"})

        self.assertEqual(
            (missing.status_code, missing.json["errors"][0]["code"]), (404, "api_error_code.resource_not_found")
        )
        self.assertEqual(self.pointers(self.call("GET", "/sessions/recap/me", self.ana)), ["/query/session_key"])
        self.assertEqual(self.call("GET", "/sessions/recap/me", query={"session_key": "s1"}).status_code, 401)


class TestChangeSession(SessionApiTest):
    def test_rename_changes_only_the_name(self):
        session = self.make_session("s1", creator=self.ana)

        response = self.call("PATCH", f"/sessions/{session.id}", self.ana, body={"name": "Saturday"})

        self.assertEqual(response.status_code, 200, response.json)
        self.assertEqual((response.json["name"], response.json["key"]), ("Saturday", "s1"))
        self.assertEqual(self.stored(session.id).name, "Saturday")

    def test_rename_takes_only_a_name(self):
        session = self.make_session("s1")

        self.assertEqual(
            self.pointers(self.call("PATCH", f"/sessions/{session.id}", self.ana, body={})), ["/body/name"]
        )
        self.assertEqual(
            self.pointers(self.call("PATCH", f"/sessions/{session.id}", self.ana, body={"name": "x", "active": False})),
            ["/body/active"],
        )
        self.assertTrue(self.stored(session.id).active)
        self.assertEqual(self.call("PATCH", "/sessions/999", self.ana, body={"name": "x"}).status_code, 404)

    def test_delete(self):
        session = self.make_session("s1", creator=self.ana)

        response = self.call("DELETE", f"/sessions/{session.id}", self.ana)

        self.assertEqual((response.status_code, response.get_data()), (204, b""))
        db.session.expire_all()
        self.assertIsNone(db.session.get(RaclottoSession, session.id))
        self.assertEqual(self.call("DELETE", f"/sessions/{session.id}", self.ana).status_code, 404)

    def test_close_judges_the_achievements_waiting_for_the_end(self):
        session = self.make_session("s1", creator=self.ana)
        potato = self.make_ingredient(session, "Potato")
        self.make_pan(self.ana, session, [potato], minutes_ago=5)
        self.make_pan(self.ben, session, [potato], minutes_ago=1)

        response = self.call("POST", "/sessions/close", self.ana, body={"key": "s1"})

        self.assertEqual(response.status_code, 200, response.json)
        self.assertFalse(response.json["active"])
        self.assertFalse(self.stored(session.id).active)
        db.session.refresh(self.ben)
        self.assertIn("Last Pan standing", {a.title for a in self.ben.achievements})

    def test_reactivate(self):
        session = self.closed("s1")

        response = self.call("POST", "/sessions/reactivate", self.ana, body={"key": "s1"})

        self.assertEqual(response.status_code, 200, response.json)
        self.assertTrue(response.json["active"])
        self.assertTrue(self.stored(session.id).active)

    def test_a_closed_session_can_still_be_renamed_and_deleted(self):
        session = self.closed("s1")

        renamed = self.call("PATCH", f"/sessions/{session.id}", self.ana, body={"name": "Saturday"})
        deleted = self.call("DELETE", f"/sessions/{session.id}", self.ana)

        self.assertEqual((renamed.status_code, deleted.status_code), (200, 204), renamed.json)

    def test_close_and_reactivate_need_a_known_key(self):
        for path in ("/sessions/close", "/sessions/reactivate"):
            with self.subTest(path=path):
                self.assertEqual(self.pointers(self.call("POST", path, self.ana, body={})), ["/body/key"])
                self.assertEqual(self.call("POST", path, self.ana, body={"key": "nope"}).status_code, 404)
                self.assertEqual(self.call("POST", path, body={"key": "nope"}).status_code, 401)

    def changes(self, session: RaclottoSession, user: User) -> list[int]:
        return [
            self.call("PATCH", f"/sessions/{session.id}", user, body={"name": "mine"}).status_code,
            self.call("POST", "/sessions/close", user, body={"key": session.key}).status_code,
            self.call("POST", "/sessions/reactivate", user, body={"key": session.key}).status_code,
            self.call("DELETE", f"/sessions/{session.id}", user).status_code,
        ]

    def test_only_the_creator_may_change_a_session(self):
        session = self.make_session("s1", creator=self.ana)

        self.assertEqual(self.changes(session, self.ben), [403, 403, 403, 403])
        stored = self.stored(session.id)
        self.assertEqual((stored.name, stored.active), ("s1", True))
        self.assertEqual(self.changes(session, self.ana), [200, 200, 200, 204])

    def test_an_admin_may_change_any_session(self):
        root = self.make_user("root", is_admin=True)

        self.assertEqual(self.changes(self.make_session("s1", creator=self.ana), root), [200, 200, 200, 204])
        self.assertEqual(self.changes(self.make_session("s2"), root), [200, 200, 200, 204])

    def test_a_session_without_a_creator_is_only_an_admins_to_change(self):
        session = self.make_session("s1")

        self.assertEqual(self.changes(session, self.ana), [403, 403, 403, 403])

    def test_timestamp_is_iso_with_the_servers_offset(self):
        session = self.make_session("s1")
        session.timestamp = datetime(2026, 11, 18, 19, 30, 5)
        db.session.commit()

        self.assertEqual(
            self.call("GET", f"/sessions/{session.id}", self.ana).json["timestamp"], "2026-11-18T19:30:05+01:00"
        )


class TestCoHosts(SessionApiTest):
    """Members the creator lets manage the session too (ADR 0029)."""

    def setUp(self):
        super().setUp()
        self.session = Sessions().create(self.ana, "Friday")
        Sessions().join(self.ben, self.session)
        self.root = self.make_user("root", is_admin=True)
        db.session.commit()
        self.path = f"/sessions/{self.session.id}"

    def change(self, method: str, by: User | None, who: User) -> int:
        return self.call(method, f"{self.path}/co-hosts/{who.id}", by).status_code

    def seen_by(self, viewer: User) -> tuple[bool, bool]:
        session = self.call("GET", self.path, viewer).json
        [listed] = self.call("GET", "/sessions", viewer).json
        self.assertEqual(listed, session)
        return session["may_manage"], session["may_delete"]

    def test_a_co_host_manages_the_session_until_dismissed_but_never_deletes_it(self):
        self.assertEqual(self.seen_by(self.ben), (False, False))
        self.assertEqual(self.call("PATCH", self.path, self.ben, body={"name": "mine"}).status_code, 403)

        self.assertEqual(self.change("PUT", self.ana, self.ben), 204)

        self.assertEqual(self.seen_by(self.ben), (True, False))
        self.assertEqual(self.call("PATCH", self.path, self.ben, body={"name": "ours"}).status_code, 200)
        for change in ("close", "reactivate"):
            done = self.call("POST", f"/sessions/{change}", self.ben, body={"key": self.session.key})
            self.assertEqual((done.status_code, done.json["may_manage"]), (200, True))
        self.assertEqual(self.call("DELETE", self.path, self.ben).status_code, 403)

        self.assertEqual(self.change("DELETE", self.ana, self.ben), 204)

        self.assertEqual(self.seen_by(self.ben), (False, False))
        self.assertEqual(self.call("PATCH", self.path, self.ben, body={"name": "mine"}).status_code, 403)

    def test_a_co_host_of_one_session_manages_no_other_of_its_party(self):
        garden = Sessions().create(self.ana, "Garden")
        Parties().link(self.session, garden)
        db.session.commit()
        self.assertEqual(self.change("PUT", self.ana, self.ben), 204)

        for path in (self.path, f"/sessions/{garden.id}"):
            places = self.call("GET", path, self.ben).json["party"]["sessions"]
            self.assertEqual(
                [(place["name"], place["may_manage"]) for place in places], [("Friday", True), ("Garden", False)]
            )

    def test_only_the_creator_and_admins_choose_them(self):
        cleo = self.make_user("cleo")
        Sessions().join(cleo, self.session)
        db.session.commit()

        with self.recorded_writes() as writes:
            self.assertEqual(self.change("PUT", self.ben, self.ben), 403)
            self.assertEqual(self.change("PUT", None, self.ben), 401)
        self.assertEqual(writes, [])
        self.assertEqual(self.change("PUT", self.root, self.ben), 204)
        self.assertEqual(self.change("PUT", self.ben, cleo), 403)
        self.assertEqual(self.change("PUT", self.ana, cleo), 204)
        self.assertEqual(self.change("DELETE", self.ben, cleo), 403)
        self.assertEqual(self.change("DELETE", self.root, cleo), 204)

    def test_a_co_host_steps_down(self):
        self.change("PUT", self.ana, self.ben)

        self.assertEqual(self.change("DELETE", self.ben, self.ben), 204)
        self.assertEqual(self.change("DELETE", self.ben, self.ben), 204)

        self.assertEqual(self.seen_by(self.ben), (False, False))

    def test_who_can_be_none_and_what_is_unknown(self):
        diet = dict.fromkeys((*CATEGORIES, *SUBSTANCES), True)
        oma = Accounts().seat(self.ana, self.session, "oma", diet)
        db.session.commit()

        self.assertEqual(self.change("PUT", self.root, self.ana), 400)
        self.assertEqual(self.change("PUT", self.ana, oma), 400)
        self.assertEqual(self.change("PUT", self.ana, self.root), 404)
        self.assertEqual(self.call("PUT", f"{self.path}/co-hosts/999", self.ana).status_code, 404)
        self.assertEqual(self.call("PUT", f"/sessions/999/co-hosts/{self.ben.id}", self.ana).status_code, 404)

    def test_the_members_with_their_part_are_only_for_whoever_manages_the_session(self):
        diet = dict.fromkeys((*CATEGORIES, *SUBSTANCES), True)
        oma = Accounts().seat(self.ana, self.session, "Oma", diet)
        db.session.commit()
        path = f"{self.path}/members"
        self.assertEqual(self.call("GET", path, self.ben).status_code, 403)
        self.assertEqual(self.call("GET", "/sessions/999/members", self.ana).status_code, 404)

        self.change("PUT", self.ana, self.ben)

        members = self.call("GET", path, self.ben)
        self.assertEqual(
            [(member["user"]["name"], member["role"]) for member in members.json],
            [("ana", "creator"), ("ben", "co_host"), ("Oma", "seated")],
        )
        self.assertEqual(members.json[2]["user"], UserSummaryDto.of(oma).model_dump(mode="json"))

    def test_a_co_host_seats_a_guest_and_corrects_the_diet_of_one_somebody_else_seated(self):
        diet = dict.fromkeys((*CATEGORIES, *SUBSTANCES), True)
        oma = Accounts().seat(self.ana, self.session, "oma", diet)
        db.session.commit()
        body = {"name": "oma", **diet, "nuts": False, "same_person": True}
        self.assertEqual(self.call("POST", f"{self.path}/guests", self.ben, body=body).status_code, 403)
        self.change("PUT", self.ana, self.ben)

        unsaid = self.call("POST", f"{self.path}/guests", self.ben, body={**body, "same_person": False})
        self.assertEqual((unsaid.status_code, unsaid.json["errors"][0]["code"]), (409, "api_error_code.guest_known"))
        self.assertEqual(self.call("POST", f"{self.path}/guests", self.ben, body=body).status_code, 200)

        db.session.refresh(oma)
        self.assertFalse(oma.nuts)
        self.change("DELETE", self.ana, self.ben)
        again = self.call("POST", f"{self.path}/guests", self.ben, body={**body, "nuts": True})
        self.assertEqual(again.status_code, 403)

    def test_a_list_of_sessions_takes_no_more_questions_for_more_of_them(self):
        asked = []
        ana_id, ben_id = self.ana.id, self.ben.id
        for size in (2, 12):
            ana, ben = (db.session.get_one(User, user_id) for user_id in (ana_id, ben_id))
            for number in range(size):
                Sessions().join(ben, Sessions().create(ana, f"{size}-{number}"))
            db.session.commit()
            asked.append(self.cost("GET", "/sessions", ben_id).statements)

        few, many = asked
        # Each one's party is asked for apart, as before there were co-hosts.
        self.assert_no_growth(few, many, allowed=12)


class TestSeatGuest(SessionApiTest):
    GUEST = {"name": "oma", **dict.fromkeys((*CATEGORIES, *SUBSTANCES), True), "nuts": False}

    def setUp(self):
        super().setUp()
        self.session = self.make_session("s1", creator=self.ana)

    def seat(self, user: User | None, body: dict):
        return self.call("POST", f"/sessions/{self.session.id}/guests", user, body=body)

    def test_the_answer_is_what_anyone_may_see_of_them_with_no_diet_and_no_token(self):
        response = self.seat(self.ana, self.GUEST)

        self.assertEqual((response.status_code, response.json["name"]), (200, "oma"))
        self.assertEqual(set(response.json), set(UserSummaryDto.model_fields))
        self.assertFalse(db.session.get_one(User, response.json["id"]).nuts)
        standings = self.call("GET", "/stats", self.ben, query={"session_key": "s1"}).json["standings"]
        self.assertIn("oma", [entry["user"]["name"] for entry in standings])

    def test_every_flag_has_to_be_said(self):
        for flag in (*CATEGORIES, *SUBSTANCES):
            for body in ({k: v for k, v in self.GUEST.items() if k != flag}, {**self.GUEST, flag: None}):
                self.assertEqual(self.pointers(self.seat(self.ana, body)), [f"/body/{flag}"])
        self.assertEqual(self.pointers(self.seat(self.ana, {**self.GUEST, "name": "ben"})), ["/body/name"])

    def test_a_known_guest_has_a_code_of_their_own_and_same_person_replaces_the_diet(self):
        oma = db.session.get_one(User, self.seat(self.ana, self.GUEST).json["id"])

        again = self.seat(self.ana, {**self.GUEST, "nuts": True})
        self.assertEqual((again.status_code, again.json["errors"][0]["code"]), (409, "api_error_code.guest_known"))
        self.assertFalse(oma.nuts)

        corrected = self.seat(self.ana, {**self.GUEST, "nuts": True, "egg": False, "same_person": True})
        self.assertEqual((corrected.status_code, corrected.json["id"]), (200, oma.id))
        db.session.refresh(oma)
        self.assertEqual((oma.nuts, oma.egg), (True, False))

    def test_only_whoever_manages_the_session_is_told_who_has_no_phone(self):
        guest = self.seat(self.ana, self.GUEST).json
        Sessions().join(self.ben, self.session)
        db.session.commit()
        path = f"/sessions/{self.session.id}/guests"

        self.assertEqual(self.call("GET", path, self.ana).json, [guest])
        self.assertEqual(self.call("GET", path, self.ben).status_code, 403)
        self.assertEqual(self.call("GET", "/sessions/999/guests", self.ana).status_code, 404)
        for public in (f"/users/{guest['id']}", "/users", "/stats?session_key=s1", "/pans/filters?session_key=s1"):
            self.assertNotIn(
                "seated",
                self.call("GET", public, self.make_user(f"root{len(public)}", is_admin=True)).get_data(as_text=True),
            )

    def test_only_whoever_manages_the_session_seats_anyone(self):
        Sessions().join(self.ben, self.session)
        db.session.commit()

        with self.recorded_writes() as writes:
            self.assertEqual(self.seat(self.ben, self.GUEST).status_code, 403)
            self.assertEqual(self.seat(None, self.GUEST).status_code, 401)
        self.assertEqual(writes, [])
        self.assertEqual(self.seat(self.make_user("root", is_admin=True), self.GUEST).status_code, 200)

    def test_an_unknown_session_is_404_and_a_closed_one_409(self):
        self.assertEqual(self.call("POST", "/sessions/999/guests", self.ana, body=self.GUEST).status_code, 404)
        self.session.active = False
        db.session.commit()

        self.assertEqual(self.seat(self.ana, self.GUEST).status_code, 409)


class TestDeleteSeatedGuests(SessionApiTest):
    def test_they_go_with_their_last_session_and_everything_of_theirs(self):
        s1, s2 = self.make_session("s1", creator=self.ana), self.make_session("s2", creator=self.ana)
        ingredients = [self.make_ingredient(s1, "Leek"), self.make_ingredient(s1, "Potato")]
        diet = dict.fromkeys((*CATEGORIES, *SUBSTANCES), True)
        oma, opa = (Accounts().seat(self.ana, s1, name, diet) for name in ("oma", "opa"))
        Accounts().seat(self.ana, s2, "opa", diet, same_person=True)
        Accounts().join_as_guest(s1.join_code, "phone", None)
        db.session.commit()
        Rounds().roll(self.ana, s1, "a-round-of-the-test", [oma.id, opa.id], RollOptions(num_fill=2, num_sauce=0))
        db.session.commit()
        pan = db.session.query(Pan).filter_by(user_id=oma.id).one()
        self.call("POST", "/ratings", self.ana, body={"pan_id": pan.id, "rating": 5})
        self.assertTrue(ingredients and oma.achievements and oma.achievement_progress)
        gone = oma.id

        self.assertEqual(self.call("DELETE", f"/sessions/{s1.id}", self.ana).status_code, 204)

        db.session.expire_all()
        left = {name for (name,) in db.session.query(User.name)}
        self.assertTrue({"ana", "opa", "phone"} <= left and "oma" not in left, left)
        for table in db.metadata.sorted_tables:
            for column in table.columns:
                if any(key.column.table.name == "user" for key in column.foreign_keys):
                    rows = db.session.execute(select(table).where(column == gone)).all()
                    self.assertEqual(rows, [], table.name)
        self.assertNotIn("oma", self.call("GET", "/stats", self.ana).get_data(as_text=True))
        # Their name is free again.
        self.assertEqual(Accounts().seat(self.ana, s2, "oma", diet).name, "oma")


class TestDeleteSession(SessionApiTest):
    """Deleting a session takes everything in it along; another session's rows stay."""

    def furnish(self, key: str) -> RaclottoSession:
        """A session ana created and ben joined, with ingredients, pans, ratings, events and configs."""
        session = self.make_session(key, creator=self.ana)
        potato = self.make_ingredient(session, "Potato")
        self.make_ingredient(session, "Aioli", IngredientType.SAUCE)
        prep_type = self.call("POST", "/preparation_type", self.ana, body={"name": "Fried"}, query={"session_key": key})
        rolled = self.call(
            "POST",
            "/pans/generate",
            self.ana,
            body={"num_fill": 1, "num_sauce": 1, "preparation_type_id": prep_type.json["id"]},
            query={"session_key": key},
        )
        picked = self.call("POST", "/pans", self.ben, body={"ingredients": [potato.id]}, query={"session_key": key})
        for response in (prep_type, rolled, picked):
            self.assertEqual(response.status_code, 200, response.json)
        rated = self.call("POST", "/ratings", self.ben, body={"pan_id": rolled.json["pan"]["id"], "rating": 4})
        event = Event(session_id=session.id, event_type="pan_swap", message="swap", data={})
        db.session.add(event)
        db.session.commit()
        dismissed = self.call("POST", f"/events/{event.id}/dismiss", self.ben)
        configured = self.call(
            "POST", "/events/configs", self.ana, body={"event_type": "pan_swap", "enabled": False, "session_key": key}
        )
        self.assertEqual((rated.status_code, dismissed.status_code, configured.status_code), (200, 204, 200))
        return session

    def rows(self) -> dict[str, int]:
        db.session.expire_all()
        return {
            table.name: db.session.execute(select(func.count()).select_from(table)).scalar_one()
            for table in db.metadata.sorted_tables
        }

    def referencing(self, session: RaclottoSession) -> dict[str, int]:
        """Rows of every table with a session_id column that name the session."""
        counts = {
            table.name: db.session.execute(
                select(func.count()).select_from(table).where(table.c.session_id == session.id)
            ).scalar_one()
            for table in db.metadata.sorted_tables
            if "session_id" in table.c
        }
        return {name: count for name, count in counts.items() if count}

    def test_deleting_a_session_removes_everything_in_it(self):
        self.furnish("kept")
        before = self.rows()
        doomed = self.furnish("doomed")

        response = self.call("DELETE", f"/sessions/{doomed.id}", self.ana)

        self.assertEqual(response.status_code, 204, response.json)
        self.assertEqual(self.referencing(doomed), {})
        self.assertEqual(db.session.execute(text("PRAGMA foreign_key_check")).all(), [])
        # Achievements earned in the session may stay, as for a deleted pan.
        changed = {name for name, count in self.rows().items() if count != before[name]}
        self.assertLessEqual(changed, {"user_achievements", "user_achievement_progress"})

    def test_another_sessions_pan_loses_only_the_deleted_sessions_ingredient(self):
        doomed, kept = self.make_session("doomed", creator=self.ana), self.make_session("kept", creator=self.ana)
        potato, onion = self.make_ingredient(doomed, "Potato"), self.make_ingredient(kept, "Onion")
        # Hand-picked pans take only their session's ingredients now; older rows may mix them.
        pan = self.make_pan(self.ben, kept, [potato, onion])

        self.assertEqual(self.call("DELETE", f"/sessions/{doomed.id}", self.ana).status_code, 204)

        fetched = self.call("GET", f"/pans/{pan.id}", self.ana).json
        self.assertEqual([i["name"] for i in fetched["ingredients"]], ["Onion"])
        self.assertEqual(db.session.execute(text("PRAGMA foreign_key_check")).all(), [])

    def test_the_creators_profile_stats_and_pans_still_load_after_deleting_a_session(self):
        doomed = self.furnish("doomed")

        self.assertEqual(self.call("DELETE", f"/sessions/{doomed.id}", self.ana).status_code, 204)

        for path, query in (
            (f"/users/{self.ana.id}", None),
            (f"/users/{self.ana.id}/stats", None),
            ("/pans", {"user_id": self.ana.id}),
            ("/pans", None),
            ("/stats", None),
            ("/achievements", None),
            ("/auth/me", None),
        ):
            with self.subTest(path=path, query=query):
                response = self.call("GET", path, self.ana, query=query)
                self.assertEqual(response.status_code, 200, response.json)
        self.assertEqual(self.call("GET", "/pans", self.ana).json["items"], [])


class TestParty(SessionApiTest):
    def setUp(self):
        super().setUp()
        self.kitchen = self.make_session("kitchen", creator=self.ana)
        self.garden = self.make_session("garden", creator=self.ana)

    def link(self, user: User, session: RaclottoSession, other_id: int):
        return self.call("POST", f"/sessions/{session.id}/party", user, body={"session_id": other_id})

    def test_linking_returns_the_session_with_its_party(self):
        self.garden.active = False
        db.session.commit()

        response = self.link(self.ana, self.kitchen, self.garden.id)

        self.assertEqual(response.status_code, 200, response.json)
        party = response.json["party"]
        self.assertEqual(set(party), {"id", "sessions"})
        self.assertEqual(
            party["sessions"],
            [
                {
                    "id": self.kitchen.id,
                    "key": "kitchen",
                    "name": "kitchen",
                    "active": True,
                    "may_manage": True,
                },
                {
                    "id": self.garden.id,
                    "key": "garden",
                    "name": "garden",
                    "active": False,
                    "may_manage": True,
                },
            ],
        )
        read = self.call("GET", f"/sessions/{self.garden.id}", self.ana).json
        self.assertEqual(read["party"], party)

    def test_a_session_outside_a_party_has_none(self):
        self.assertIsNone(self.call("GET", f"/sessions/{self.kitchen.id}", self.ana).json["party"])

    def test_linking_needs_managing_both_sessions(self):
        bens = self.make_session("bens", creator=self.ben)

        self.assertEqual(self.link(self.ana, self.kitchen, bens.id).status_code, 403)
        self.assertEqual(self.link(self.ben, bens, self.kitchen.id).status_code, 403)
        self.assertIsNone(self.stored(bens.id).party)
        root = self.make_user("root", is_admin=True)
        self.assertEqual(self.link(root, bens, self.kitchen.id).status_code, 200)

    def test_sessions_in_other_parties_or_the_same_session_are_a_conflict(self):
        attic = self.make_session("attic", creator=self.ana)
        cellar = self.make_session("cellar", creator=self.ana)
        self.link(self.ana, self.kitchen, self.garden.id)
        self.link(self.ana, attic, cellar.id)

        for response in (self.link(self.ana, self.kitchen, cellar.id), self.link(self.ana, attic, attic.id)):
            self.assertEqual(response.status_code, 409, response.json)
            self.assertEqual(response.json["errors"][0]["code"], "api_error_code.party_conflict")

    def test_linking_needs_known_sessions_and_a_session_id(self):
        path = f"/sessions/{self.kitchen.id}/party"

        self.assertEqual(self.link(self.ana, self.kitchen, 999).status_code, 404)
        unknown = self.call("POST", "/sessions/999/party", self.ana, body={"session_id": self.kitchen.id})
        self.assertEqual(unknown.status_code, 404)
        self.assertEqual(self.pointers(self.call("POST", path, self.ana, body={})), ["/body/session_id"])
        self.assertEqual(self.call("POST", path, body={"session_id": 1}).status_code, 401)

    def test_unlinking_dissolves_a_party_of_two(self):
        self.link(self.ana, self.kitchen, self.garden.id)

        response = self.call("DELETE", f"/sessions/{self.garden.id}/party", self.ana)

        self.assertEqual(response.status_code, 204)
        self.assertIsNone(self.stored(self.kitchen.id).party)
        self.assertEqual(self.call("DELETE", f"/sessions/{self.garden.id}/party", self.ana).status_code, 204)

    def test_unlinking_needs_managing_the_session_removed(self):
        bens = self.make_session("bens", creator=self.ben)
        root = self.make_user("root", is_admin=True)
        self.link(root, self.kitchen, bens.id)

        self.assertEqual(self.call("DELETE", f"/sessions/{bens.id}/party", self.ana).status_code, 403)
        self.assertEqual(self.call("DELETE", f"/sessions/{self.kitchen.id}/party", self.ben).status_code, 403)
        self.assertEqual(self.call("DELETE", "/sessions/999/party", self.ana).status_code, 404)
        self.assertEqual(self.call("DELETE", f"/sessions/{bens.id}/party", self.ben).status_code, 204)
