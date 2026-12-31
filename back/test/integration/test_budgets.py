"""Budgets: what the hot paths may ask of the database and send, so that an N+1 fails a test before it slows a table.

The point is growth: the same request in a small evening and in a much larger one. The ceilings besides have some
headroom over what was measured; raise one knowingly.
"""

import re
import uuid
from collections.abc import Iterator
from dataclasses import dataclass, replace
from datetime import datetime, timedelta
from itertools import count
from typing import ClassVar

from sqlalchemy import select, update

from back.src.driver.database import db
from back.src.entity.event import Event
from back.src.entity.event_config import EventConfig
from back.src.entity.ingredient import Ingredient, IngredientType
from back.src.entity.level import Level
from back.src.entity.pan import Pan
from back.src.entity.pan_photo import PanPhoto
from back.src.entity.preparation_type import PreparationType
from back.src.entity.profile_picture_history import ProfilePictureHistory
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.rating import Rating
from back.src.entity.user import User
from back.src.interactor.bingo import Bingo
from back.src.interactor.displays import Displays
from back.src.interactor.event_evaluators.trades import trade_between
from back.src.interactor.events import default_evaluators
from back.src.interactor.pan_photos import MAX_PHOTO_BYTES
from back.src.interactor.parties import Parties
from back.test.pictures import PICTURE
from back.test.support import AppTest, Cost, Statements

# Columns that only loading the row of a pan's photo or a profile picture asks for, the bytes among them.
PICTURE_ROW = re.compile(
    r"\b(pan_photo(_\d+)?\.(id|content)|profile_picture_history(_\d+)?\.(is_clean|profile_picture))\b"
)


@dataclass(frozen=True)
class Size:
    members: int = 3
    pans_each: int = 2
    fills: int = 4
    sauces: int = 2
    ratings_a_pan: int = 1
    events: int = 2
    preparation_types: int = 1
    evenings_before: int = 1


SMALL = Size()
# More of everything but members, whom a roll judges one by one.
LONGER = Size(pans_each=9, fills=20, sauces=10, ratings_a_pan=3, events=30, preparation_types=8, evenings_before=6)
FULLER = replace(LONGER, members=9)


@dataclass(frozen=True)
class Evening:
    """By id: each measured request starts with nothing loaded."""

    session_id: int
    key: dict[str, str]
    member_ids: list[int]

    @property
    def host(self) -> int:
        return self.member_ids[0]


class BudgetTest(AppTest):
    def setUp(self) -> None:
        super().setUp()
        self.names: Iterator[int] = count()

    def evening(self, size: Size) -> Evening:
        n = next(self.names)
        levels = db.session.scalars(select(Level)).all()
        members = []
        for m in range(size.members):
            level = levels[m % len(levels)]
            xp = level.required_experience
            user = User(name=f"user {n}-{m}", password="x", meat=True, fish=True, level=level, experience_points=xp)
            user.profile_picture_history = [ProfilePictureHistory(profile_picture=PICTURE)]
            members.append(user)
        db.session.add_all(members)
        session = self._session(f"evening {n}", members, size, timedelta())
        for before in range(size.evenings_before):
            self._session(f"evening {n} before {before}", members, SMALL, timedelta(days=before + 1))
        db.session.commit()
        return Evening(session.id, {"session_key": session.key}, [member.id for member in members])

    def _session(self, key: str, members: list[User], size: Size, ago: timedelta) -> RaclottoSession:
        now = datetime.now() - ago
        levels = db.session.scalars(select(Level)).all()
        session = RaclottoSession(key=key, name=key, created_by_user_id=members[0].id, members=list(members))
        db.session.add(session)
        db.session.flush()
        own = {"session_id": session.id}
        kinds = (IngredientType.FILL,) * size.fills + (IngredientType.SAUCE,) * size.sauces
        table = [Ingredient(name=f"i{i}", type=kind, vegan=True, **own) for i, kind in enumerate(kinds)]
        types = [PreparationType(name=f"p{p}", **own) for p in range(size.preparation_types)]
        db.session.add_all([*table, *types])
        db.session.flush()
        for p in range(size.pans_each):
            for m, author in enumerate(members):
                pan = Pan(
                    name=f"pan {p}-{m}",
                    user_id=author.id,
                    ingredients=[table[(p + m) % len(table)], table[(p + m + 1) % len(table)]],
                    preparation_type=types[(p + m) % len(types)],
                    reached_level=levels[(p + m) % len(levels)],
                    timestamp=now - timedelta(minutes=30 + 7 * p, seconds=m),
                    photo=PanPhoto(key=str(uuid.uuid4()), content=b"a photo", created_at=now),
                    **own,
                )
                db.session.add(pan)
                db.session.flush()
                for rater in (members * 3)[m + 1 : m + 1 + size.ratings_a_pan]:
                    db.session.add(Rating(rating=4, user_id=rater.id, pan_id=pan.id, **own))
        fill = {"ingredient_id": table[0].id, "ingredient_name": table[0].name}
        for e in range(size.events):
            at = now - timedelta(minutes=e)
            db.session.add(Event(event_type="ingredient_of_the_hour", message="", data=fill, created_at=at, **own))
        return session

    def start_bingo(self, evening: Evening, everybody_wins_next: bool = False) -> None:
        """A game in which everybody has every mark, and has won with them or wins with the next pan."""
        game = Bingo().start(db.session.get_one(RaclottoSession, evening.session_id), None)
        game.turn, game.marked = 1, [1] * len(game.labels)
        for card in game.cards:
            card.won_turn = None if everybody_wins_next else 1
        db.session.commit()

    def party(self, places: int, size: Size) -> tuple[dict[str, int], Evening]:
        """The query of its dashboard, and one of its places."""
        evenings = [self.evening(size) for _ in range(places)]
        first, *others = [db.session.get_one(RaclottoSession, evening.session_id) for evening in evenings]
        for other in others:
            party = Parties().link(first, other)
        db.session.commit()
        return {"party_id": party.id}, evenings[0]

    def switch_events_off(self) -> None:
        """They come by chance, which would blur a comparison."""
        for evaluator in default_evaluators():
            db.session.add(EventConfig(event_type=evaluator.event_type, enabled=False))
        db.session.commit()

    def asked(self, method: str, path: str, user_id: int, body: dict | None = None, query: dict | None = None) -> Cost:
        cost = self.cost(method, path, user_id, body, query)
        # An answer needs a picture's address, which comes with its pan or user.
        self.assertEqual([statement for statement in cost.statements if PICTURE_ROW.search(statement)], [], path)
        return cost

    def roll(self, evening: Evening) -> Statements:
        body = {"num_fill": 3, "num_sauce": 1}
        return self.asked("POST", "/pans/generate", evening.host, body, evening.key).statements

    def round(self, evening: Evening, eaters: int) -> Statements:
        ids = evening.member_ids[:eaters]
        body = {"num_fill": 3, "num_sauce": 1, "round_id": str(uuid.uuid4()), "user_ids": ids}
        return self.asked("POST", "/pans/round", evening.host, body, evening.key).statements


class RollBudgetTest(BudgetTest):
    # What a roll asks about each member of the session, to judge their achievements.
    A_MEMBER = 7

    def test_a_roll_takes_no_more_statements_in_a_longer_evening(self):
        self.switch_events_off()

        self.assert_no_growth(self.roll(self.evening(SMALL)), self.roll(self.evening(LONGER)))

    def test_a_roll_takes_a_few_more_for_each_member(self):
        self.switch_events_off()

        self.assert_no_growth(
            self.roll(self.evening(LONGER)),
            self.roll(self.evening(FULLER)),
            allowed=self.A_MEMBER * (FULLER.members - LONGER.members),
        )

    def test_a_roll_stays_under_its_ceiling_whatever_event_it_turns_up(self):
        # 112 without events, up to 130 with them.
        _, evening = self.party(2, FULLER)

        for _ in range(3):
            self.assert_at_most(150, self.roll(evening))

    def test_a_round_takes_no_more_statements_in_a_longer_evening(self):
        self.switch_events_off()

        self.assert_no_growth(self.round(self.evening(SMALL), 3), self.round(self.evening(LONGER), 3))

    def test_a_round_takes_a_little_more_for_each_eater(self):
        self.switch_events_off()

        # Everybody draws all there is, so that chance doesn't unlock now more, now less.
        # Then it is 35 for each, one of them for what they leave out, and one or none for who comes first.
        full = replace(FULLER, fills=3, sauces=1)

        self.assert_no_growth(self.round(self.evening(full), 3), self.round(self.evening(full), 9), allowed=35 * 6 + 2)

    def test_a_bingo_game_adds_little_to_a_roll_and_a_round(self):
        self.switch_events_off()
        # Everybody draws all there is, as above.
        full = replace(FULLER, fills=3, sauces=1)
        for name, roll, allowed in (
            ("a roll", self.roll, 3),
            # One for each pan, to store its marks.
            ("a round", lambda evening: self.round(evening, 9), 9 + 3),
        ):
            with self.subTest(name):
                without, playing = self.evening(full), self.evening(full)
                session = db.session.get_one(RaclottoSession, playing.session_id)
                only_on_cards = [self.make_ingredient(session, f"label {n}") for n in range(20)]
                self.start_bingo(playing)
                for ingredient in only_on_cards:
                    ingredient.available = False
                db.session.commit()

                self.assert_no_growth(roll(without), roll(playing), allowed=allowed)

    def test_a_pan_with_which_everybody_wins_takes_a_few_more_for_each(self):
        self.switch_events_off()
        without, playing = self.evening(FULLER), self.evening(FULLER)
        self.start_bingo(playing, everybody_wins_next=True)

        self.assert_no_growth(self.roll(without), self.roll(playing), allowed=5 * FULLER.members + 5)
        self.assertEqual(self.asked("GET", "/bingo", playing.host, query=playing.key).answer["game"]["turn"], 2)


class ReadBudgetTest(BudgetTest):
    # What each may take in the fuller evening.
    CEILINGS: ClassVar = {
        "/stats": 40,
        "/achievements": 22,
        "/pans": 17,
        "/pans?limit=20": 17,
        "/pans/filters": 15,
        # Polled, like the dashboard; what a poll costs that finds nothing new is in `test_revalidation.py`.
        "/sessions/by-key": 8,
        "/events": 8,
        "/events/ingredient-of-the-hour": 9,
        "/ingredients": 7,
        "/ingredients/available-counts": 7,
        "/sessions/recap/me": 20,
    }

    def read(self, path: str, evening: Evening, viewer: int | None = None) -> Cost:
        address, _, page = path.partition("?")
        query = {} if address == "/achievements" else dict(evening.key)
        if page:
            query["limit"] = page.removeprefix("limit=")
        return self.asked("GET", address, viewer or evening.host, query=query)

    def test_an_answer_takes_no_more_statements_in_a_fuller_evening(self):
        small, full = self.evening(SMALL), self.evening(FULLER)

        for path, ceiling in self.CEILINGS.items():
            with self.subTest(path):
                statements = self.read(path, full).statements
                self.assert_no_growth(self.read(path, small).statements, statements)
                self.assert_at_most(ceiling, statements)

    def test_whoever_created_nothing_asks_once_more_what_they_manage(self):
        evening = self.evening(FULLER)

        for path in ("/stats", "/pans", "/sessions/by-key"):
            with self.subTest(path):
                host, member = (self.read(path, evening, viewer).statements for viewer in evening.member_ids[:2])
                self.assert_no_growth(host, member, allowed=1)
                self.assert_at_most(self.CEILINGS[path], member)

    def test_a_trade_somebody_may_still_make_takes_a_few_more_to_judge(self):
        evening = self.evening(SMALL)
        before = self.read("/events", evening).statements
        session = db.session.get_one(RaclottoSession, evening.session_id)
        leek = self.make_ingredient(session, "Leek", allergens_checked=True)
        ana, ben = self.make_user("ana"), self.make_user("ben")
        pan, other = (self.make_pan(user, session, [leek]) for user in (ana, ben))
        trade = trade_between(pan, other)
        assert trade is not None
        db.session.add(Event(session_id=session.id, event_type="pan_swap", message="", data=trade.data))
        db.session.commit()

        cost = self.read("/events", evening)

        self.assertIn("pan_swap", [event["event_type"] for event in cost.answer])
        self.assert_no_growth(before, cost.statements, allowed=14)

    def test_what_a_display_polls_takes_no_more_statements_in_a_fuller_evening(self):
        def polled(size: Size) -> dict[str, Cost]:
            party, evening = self.party(2, size)
            self.start_bingo(evening)
            session = db.session.get_one(RaclottoSession, evening.session_id)
            display, token = Displays().open()
            assert display.code is not None
            Displays().pair(db.session.get_one(User, evening.host), session, display.code)
            db.session.commit()
            as_display = {"Authorization": f"Bearer {token}"}
            return {
                name: self.cost_for(as_display, "GET", path, query=query)
                for name, path, query in (
                    ("itself", "/displays/me", None),
                    ("its session", "/stats", evening.key),
                    ("its party", "/stats", party),
                    ("the hour", "/events/ingredient-of-the-hour", evening.key),
                    ("the bingo", "/bingo", evening.key),
                )
            }

        # As many ingredients as a bingo game needs.
        small, full = polled(replace(SMALL, fills=20, sauces=10)), polled(FULLER)

        ceilings = {"itself": 10, "its session": 40, "its party": 45, "the hour": 9, "the bingo": 14}
        for name, ceiling in ceilings.items():
            with self.subTest(name):
                statements = full[name].statements
                self.assertEqual([each for each in statements if PICTURE_ROW.search(each)], [])
                self.assert_no_growth(small[name].statements, statements)
                self.assert_at_most(ceiling, statements)

    def test_the_seated_guests_take_no_more_statements_for_more_of_them(self):
        asked = []
        for size in (SMALL, FULLER):
            evening = self.evening(size)
            db.session.execute(update(User).where(User.id.in_(evening.member_ids[1:])).values(seated=True))
            db.session.commit()
            asked.append(self.asked("GET", f"/sessions/{evening.session_id}/guests", evening.host))

        few, many = asked
        self.assertEqual((len(few.answer), len(many.answer)), (2, 8))
        self.assert_no_growth(few.statements, many.statements)
        self.assert_at_most(10, many.statements)

    def test_a_sessions_members_take_no_more_statements_for_more_of_them(self):
        few, many = (
            self.asked("GET", f"/sessions/{evening.session_id}/members", evening.host)
            for evening in (self.evening(SMALL), self.evening(FULLER))
        )

        self.assertEqual((len(few.answer), len(many.answer)), (SMALL.members, FULLER.members))
        self.assert_no_growth(few.statements, many.statements)
        self.assert_at_most(10, many.statements)

    def test_a_bingo_game_takes_no_more_statements_for_more_cards_and_winners(self):
        for path in ("/bingo", "/bingo/cards"):
            with self.subTest(path):
                asked: list[Statements] = []
                for size in (LONGER, FULLER):
                    evening = self.evening(size)
                    self.start_bingo(evening)
                    asked.append(self.asked("GET", path, evening.host, query=evening.key).statements)

                few, many = asked
                self.assert_no_growth(few, many)
                self.assert_at_most(14, many)

    def test_a_win_adds_one_statement_to_the_poll_of_the_events(self):
        self.switch_events_off()
        evening = self.evening(LONGER)
        self.start_bingo(evening, everybody_wins_next=True)
        before = self.read("/events", evening).statements
        self.roll(evening)

        won = self.read("/events", evening)

        self.assertIn("bingo", [event["event_type"] for event in won.answer])
        self.assert_no_growth(before, won.statements, allowed=1)

    def test_the_dashboard_of_all_time_takes_no_more_statements_for_more_evenings(self):
        # It shows ten pans, so fewer to begin with.
        small = self.asked("GET", "/stats", self.evening(replace(SMALL, evenings_before=0)).member_ids[1])
        full = self.asked("GET", "/stats", self.evening(FULLER).member_ids[1])

        self.assert_no_growth(small.statements, full.statements)
        self.assert_at_most(22, full.statements)

    def test_a_partys_dashboard_takes_no_more_statements_in_fuller_evenings(self):
        small, full = (
            self.asked("GET", "/stats", place.host, query=party).statements
            for party, place in (self.party(2, SMALL), self.party(2, FULLER))
        )

        self.assert_no_growth(small, full)
        self.assert_at_most(45, full)

    def test_a_partys_dashboard_takes_a_few_more_for_each_place(self):
        two, five = (
            self.asked("GET", "/stats", place.host, query=party).statements
            for party, place in (self.party(2, SMALL), self.party(5, SMALL))
        )

        # Each place's members and ingredient of the hour are asked for apart.
        self.assert_no_growth(two, five, allowed=4 * 3)

    def test_no_answer_grows_with_the_weight_of_its_pictures(self):
        party, evening = self.party(2, SMALL)

        def sizes() -> dict[str, int]:
            return {
                **{path: self.read(path, evening).size for path in self.CEILINGS},
                "/stats of a party": self.asked("GET", "/stats", evening.host, query=party).size,
                "/stats of all time": self.asked("GET", "/stats", evening.host).size,
            }

        dashboard = self.read("/stats", evening).answer
        self.assertTrue(all(pan["photo"] and pan["author"]["profile_picture"] for pan in dashboard["pans"]))
        light = sizes()
        db.session.execute(update(ProfilePictureHistory).values(profile_picture=PICTURE + "A" * 1_000_000))
        db.session.execute(update(PanPhoto).values(content=bytes(MAX_PHOTO_BYTES)))
        db.session.commit()

        self.assertEqual(sizes(), light)
