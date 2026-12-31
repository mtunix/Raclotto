"""What becomes of an ingredient somebody leaves out, everywhere ``Diet`` is asked, and that nobody else hears of it."""

import json
import random
import uuid

from sqlalchemy import func, select

from back.src.driver.database import db
from back.src.entity.event import Event
from back.src.entity.ingredient import Ingredient, IngredientType
from back.src.entity.left_out_ingredient import LeftOutIngredient
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.bingo import Bingo
from back.src.interactor.diet import Diet
from back.src.interactor.drawable import Counts, Drawable
from back.src.interactor.event_evaluators.trades import trade_between
from back.src.interactor.events import Events
from back.src.interactor.ingredient_catalog import IngredientCatalog
from back.src.interactor.label_warnings import LabelWarnings
from back.src.interactor.left_out import LeftOut
from back.src.interactor.pan_roll import PanRoll, RollError, RollOptions
from back.src.interactor.rounds import RoundError, Rounds
from back.src.interactor.sessions import ClosedSessionError, Sessions
from back.test.support import AppTest

FILL, SAUCE = IngredientType.FILL, IngredientType.SAUCE
ALL = RollOptions(num_fill=9, num_sauce=9)


class LeftOutTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.ben = self.make_user("ben")
        self.session = self.make_session("s1", creator=self.ana)
        for user in (self.ana, self.ben):
            Sessions().join(user, self.session)
        self.olive = self.make_ingredient(self.session, "Olive", allergens_checked=True)
        self.potato = self.make_ingredient(self.session, "Potato", allergens_checked=True)
        self.pesto = self.make_ingredient(self.session, "Pesto", SAUCE, allergens_checked=True)
        self.query = {"session_key": "s1"}

    def leave_out(self, user: User, *ingredients: Ingredient) -> None:
        for ingredient in ingredients:
            LeftOut(user).add(ingredient)
        db.session.commit()

    def drawn(self, user: User, options: RollOptions = ALL) -> set[str | None]:
        pan = PanRoll(random.Random(1), events=Events(())).roll(user, "s1", options).pan
        db.session.commit()
        return {ingredient.name for ingredient in pan.ingredients}

    def rows(self) -> int:
        return db.session.scalar(select(func.count()).select_from(LeftOutIngredient)) or 0


class TestSayingIt(LeftOutTest):
    def test_twice_is_once_and_it_can_be_taken_back(self):
        self.leave_out(self.ana, self.olive, self.olive)
        self.assertEqual((self.rows(), Diet.of(self.ana).left_out), (1, {self.olive.id}))

        for _ in range(2):
            LeftOut(self.ana).remove(self.olive)
            db.session.commit()

        self.assertEqual((self.rows(), Diet.of(self.ana).left_out), (0, frozenset()))

    def test_a_closed_session_takes_neither(self):
        self.leave_out(self.ana, self.olive)
        self.session.active = False
        db.session.commit()

        for change, ingredient in ((LeftOut(self.ana).remove, self.olive), (LeftOut(self.ana).add, self.potato)):
            with self.subTest(ingredient.name), self.assertRaises(ClosedSessionError):
                change(ingredient)
        self.assertEqual(self.rows(), 1)

    def test_it_goes_with_the_user_and_with_the_session(self):
        cleo = self.make_user("cleo")
        self.leave_out(cleo, self.olive)
        self.leave_out(self.ben, self.olive, self.pesto)

        db.session.delete(cleo)
        db.session.commit()
        self.assertEqual(self.rows(), 2)
        Sessions().delete(self.session, self.ana)
        db.session.commit()

        self.assertEqual((self.rows(), Diet.of(self.ben).left_out), (0, frozenset()))

    def test_it_stays_through_a_rename_a_refill_and_a_changed_diet(self):
        self.leave_out(self.ana, self.olive)

        IngredientCatalog().update(self.ben, self.olive, {"name": "Olives"})
        IngredientCatalog().set_available(self.ben, self.olive, False)
        IngredientCatalog().set_available(self.ben, self.olive, True)
        self.assertEqual(self.call("PATCH", "/auth/me", self.ana, {"meat": True}).status_code, 200)

        self.assertEqual(Diet.of(self.ana), Diet(meat=True, left_out=frozenset({self.olive.id})))

    def test_the_same_name_in_another_session_is_another_ingredient(self):
        other = self.make_ingredient(self.make_session("s2"), "Olive")

        self.leave_out(self.ana, self.olive)

        self.assertTrue(Diet.of(self.ana).allows(other))


class TestWhatFollows(LeftOutTest):
    def test_a_roll_and_a_bandit_roll_never_draw_it_while_everybody_elses_do(self):
        self.leave_out(self.ana, self.olive)

        for options in (ALL, RollOptions(total_columns=9)):
            with self.subTest(options=options):
                self.assertEqual(self.drawn(self.ana, options), {"Potato", "Pesto"})
                self.assertEqual(self.drawn(self.ben, options), {"Olive", "Potato", "Pesto"})

    def test_a_round_leaves_it_out_of_their_pan_alone(self):
        self.leave_out(self.ben, self.olive)

        round_ = Rounds(random.Random(1)).roll(self.ana, self.session, "r", [self.ana.id, self.ben.id], ALL)

        got = {outcome.pan.user_id: {i.name for i in outcome.pan.ingredients} for outcome in round_.outcomes}
        self.assertEqual(
            got, {self.ana.id: {"Olive", "Potato", "Pesto"}, self.ben.id: {"Potato", "Pesto"}}, round_.skipped
        )

    def test_the_counts_go_down_and_whats_unchecked_awaits_no_check_for_them(self):
        nora = self.make_user("nora", nuts=False)
        corn = self.make_ingredient(self.session, "Corn")
        pool = Drawable(self.session)
        self.assertEqual(pool.counts(Diet.of(nora))[FILL], Counts(allowed=2, total=3, unchecked=1))

        self.leave_out(nora, self.olive, corn)

        self.assertEqual(pool.counts(Diet.of(nora))[FILL], Counts(allowed=1, total=3, unchecked=0))

    def test_the_ingredient_of_the_hour_is_not_put_into_their_pan_though_they_opted_in(self):
        data = {"ingredient_id": self.olive.id, "ingredient_name": "Olive"}
        db.session.add(Event(session_id=self.session.id, event_type="ingredient_of_the_hour", message="", data=data))
        for user in (self.ana, self.ben):
            user.add_ingredient_of_the_hour = True
        self.leave_out(self.ana, self.olive)

        one = RollOptions(num_fill=1, num_sauce=0)

        self.assertEqual((self.drawn(self.ana, one), self.drawn(self.ben, one)), ({"Potato"}, {"Olive"}))
        seen = {
            user.name: self.call("GET", "/events/ingredient-of-the-hour", user, query=self.query).json["ingredient"]
            for user in (self.ana, self.ben)
        }
        self.assertEqual(
            {name: (hour["left_out"], hour["applicable"]) for name, hour in seen.items()},
            {"ana": (True, False), "ben": (False, True)},
        )

    def test_nobody_is_told_to_take_it_in_a_trade(self):
        for hater, other in ((self.ana, self.ben), (self.ben, self.ana)):
            with self.subTest(hater.name):
                holds = self.make_pan(hater, self.session, [self.potato])
                handed = self.make_pan(other, self.session, [self.potato, self.olive])
                self.assertIsNotNone(trade_between(handed, holds))

                self.leave_out(hater, self.olive)

                self.assertIsNone(trade_between(handed, holds))
                self.assertIsNone(trade_between(holds, handed))
                LeftOut(hater).remove(self.olive)

    def test_the_ingredient_somebody_left_out_still_marks_their_bingo_card(self):
        for n in range(21):
            self.make_ingredient(self.session, f"i{n}", allergens_checked=True)
        # As many names as a card has, so it is on every card.
        self.leave_out(self.ben, self.olive)
        game = Bingo(random.Random(1)).start(self.session, None)

        pan = PanRoll(random.Random(1), events=Events(())).roll(self.ana, "s1", RollOptions(num_fill=23)).pan

        self.assertIn(self.olive, pan.ingredients)
        card = Bingo().card(game, self.ben)
        assert card is not None
        self.assertEqual([cell.marked for cell in card.cells if cell.label == "Olive"], [True])

    def test_a_hand_picked_pan_may_have_it(self):
        self.leave_out(self.ana, self.olive)

        self.assertEqual(self.drawn(self.ana, RollOptions(ingredient_ids=[self.olive.id])), {"Olive"})


class TestAllergens(LeftOutTest):
    """Taste neither stands in for an allergen nor hides one."""

    def setUp(self):
        super().setUp()
        self.nora = self.make_user("nora", nuts=False)
        self.walnut = self.make_ingredient(self.session, "Walnut", nuts=True, allergens_checked=True)
        self.corn = self.make_ingredient(self.session, "Corn")

    def test_a_hand_picked_pan_is_refused_for_them_all_the_same(self):
        self.leave_out(self.nora, self.walnut, self.corn)

        with self.assertRaises(RollError) as raised:
            self.drawn(self.nora, RollOptions(ingredient_ids=[self.walnut.id, self.corn.id]))

        refused = raised.exception.refused
        assert refused is not None
        self.assertEqual((refused.not_tolerated, refused.unchecked), (["Walnut"], ["Corn"]))

    def test_whoever_has_it_in_their_pan_is_warned_of_a_new_one_all_the_same(self):
        self.make_pan(self.nora, self.session, [self.olive])
        self.leave_out(self.nora, self.olive)

        IngredientCatalog().update(self.ana, self.olive, {"nuts": True})
        db.session.commit()

        events = self.call("GET", "/events", self.nora, query=self.query).json
        self.assertEqual([event["data"]["allergens"] for event in events], [["nuts"]])

    def test_taking_it_back_brings_back_nothing_their_allergens_refuse(self):
        self.leave_out(self.nora, self.walnut, self.corn)
        for ingredient in (self.walnut, self.corn):
            LeftOut(self.nora).remove(ingredient)
        db.session.commit()

        self.assertEqual(self.drawn(self.nora), {"Olive", "Potato", "Pesto"})


class TestStatements(LeftOutTest):
    def test_what_many_people_leave_out_is_asked_for_at_once(self):
        """Starting a bingo and warning of an allergen ask everybody's ``Diet`` in a loop."""
        for n in range(24):
            self.make_ingredient(self.session, f"i{n}")
        for n in range(6):
            user = self.make_user(f"u{n}", egg=False)
            Sessions().join(user, self.session)
            self.leave_out(user, self.potato)
            self.make_pan(user, self.session, [self.olive])

        ids = self.session.id, self.olive.id
        for name, ask in (
            ("bingo", lambda session, _: Bingo().start(session, None)),
            ("warnings", lambda session, olive: LabelWarnings().allergens_added(session, {olive: ("egg",)})),
        ):
            with self.subTest(name):
                db.session.expunge_all()
                session, olive = db.session.get_one(RaclottoSession, ids[0]), db.session.get_one(Ingredient, ids[1])
                with self.recorded_statements() as statements:
                    ask(session, olive)
                asked = [statement for statement in statements if "FROM user_left_out_ingredient" in statement]
                self.assertEqual(len(asked), 1)


class TestNothingToDraw(LeftOutTest):
    def refused(self, user: User, options: RollOptions = ALL) -> RollError.Kind:
        with self.recorded_writes() as writes, self.assertRaises(RollError) as raised:
            PanRoll(random.Random(1)).roll(user, "s1", options)
        self.assertEqual(writes, [])
        return raised.exception.kind

    def test_with_everything_left_out_a_roll_says_so(self):
        self.leave_out(self.ana, self.olive, self.potato, self.pesto)

        for options in (ALL, RollOptions(total_columns=3)):
            self.assertEqual(self.refused(self.ana, options), RollError.Kind.ALL_LEFT_OUT)
        answer = self.call("POST", "/pans/generate", self.ana, {}, self.query)
        self.assertEqual((answer.status_code, answer.json["errors"][0]["code"]), (409, "api_error_code.all_left_out"))

    def test_it_is_named_too_where_what_they_leave_out_would_have_to_be_checked(self):
        for ingredient in (self.olive, self.potato, self.pesto):
            ingredient.nuts = True
        nora = self.make_user("nora", nuts=False)
        self.leave_out(nora, self.make_ingredient(self.session, "Corn"))

        self.assertEqual(self.refused(nora), RollError.Kind.ALL_LEFT_OUT)

    def test_only_what_was_asked_for_counts(self):
        self.leave_out(self.ana, self.pesto)

        self.assertEqual(self.refused(self.ana, RollOptions(num_fill=0, num_sauce=2)), RollError.Kind.ALL_LEFT_OUT)
        self.assertEqual(self.refused(self.ana, RollOptions(num_fill=0, num_sauce=0)), RollError.Kind.NO_INGREDIENTS)

    def test_a_missing_check_is_named_first(self):
        nora = self.make_user("nora", nuts=False)
        self.make_ingredient(self.session, "Corn")
        self.leave_out(nora, self.olive, self.potato, self.pesto)

        self.assertEqual(self.refused(nora), RollError.Kind.NOTHING_CHECKED)

    def test_it_is_not_named_where_the_rest_of_the_diet_refuses_everything_anyway(self):
        for ingredient in (self.olive, self.potato, self.pesto):
            ingredient.nuts = True
        nora = self.make_user("nora", nuts=False)
        self.leave_out(nora, self.olive)

        self.assertEqual(self.refused(nora), RollError.Kind.NO_INGREDIENTS)

    def test_whoever_rolls_a_round_hears_that_somebody_got_none_but_not_why(self):
        meat = self.make_user("vic", vegetarian=False)
        for ingredient in (self.olive, self.potato, self.pesto):
            ingredient.vegan, ingredient.vegetarian = False, True
        Sessions().join(meat, self.session)
        self.leave_out(self.ben, self.olive, self.potato, self.pesto)

        def skipped(user: User) -> dict:
            body = {"round_id": str(uuid.uuid4()), "user_ids": [self.ana.id, user.id]}
            [person] = self.call("POST", "/pans/round", self.ana, body, self.query).json["skipped"]
            return {field: value for field, value in person.items() if field != "user"}

        self.assertEqual(skipped(self.ben), skipped(meat))

        kinds = []
        for user in (self.ben, meat):
            with self.assertRaises(RoundError) as raised:
                Rounds(random.Random(1)).roll(self.ana, self.session, str(uuid.uuid4()), [user.id], ALL)
            kinds.append(raised.exception.kind)
        self.assertEqual(kinds, [RoundError.Kind.NOBODY_SERVED] * 2)


class TestNobodyElseLearnsOfIt(LeftOutTest):
    """A table of two: whatever ana may ask for reads the same before and after ben leaves something out."""

    def answers(self, user: User) -> dict[str, str]:
        """Every GET about the table or about ben, as text."""
        paths = [
            "/achievements",
            "/achievements/leaderboard",
            "/bingo?session_key=s1",
            "/bingo/cards?session_key=s1",
            "/events?session_key=s1",
            "/events/ingredient-of-the-hour?session_key=s1",
            "/ingredients",
            "/ingredients?session_key=s1",
            f"/ingredients/{self.olive.id}",
            "/ingredients/available-counts?session_key=s1",
            "/ingredients/export?session_key=s1",
            "/pans?session_key=s1",
            "/pans/filters?session_key=s1",
            "/sessions",
            "/sessions/by-key?session_key=s1",
            "/sessions/recap?session_key=s1",
            f"/sessions/{self.session.id}/guests",
            "/stats",
            "/stats?session_key=s1",
            "/users",
            f"/users/{self.ben.id}",
            f"/users/{self.ben.id}/stats",
        ]
        answers = {}
        for path in paths:
            response = self.call("GET", path, user)
            self.assertEqual(response.status_code, 200, path)
            answers[path] = response.get_data(as_text=True)
        return answers

    def test_the_labels_of_a_bingo_started_afterwards_are_the_same(self):
        """At a table of two, a missing one would be the other's: whoever starts it can leave out all of them."""
        for n in range(24):
            self.make_ingredient(self.session, f"i{n}", allergens_checked=True)
        # What no diet here allows is on no card, left out or not.
        self.make_ingredient(self.session, "Walnut", nuts=True, allergens_checked=True)
        self.make_ingredient(self.session, "Corn")
        self.make_ingredient(self.session, "Ham", meat=True, allergens_checked=True)
        for user in (self.ana, self.ben):
            user.meat, user.nuts = False, False

        def labels() -> set[str]:
            running = self.session.bingo_game
            game = Bingo(random.Random(1)).start(self.session, running.key if running else None)
            db.session.commit()
            return {label["name"] for label in game.labels}

        before = labels()
        self.assertEqual(before, {"Olive", "Potato", "Pesto", *(f"i{n}" for n in range(24))})

        self.leave_out(self.ana, *self.session.ingredients)
        self.leave_out(self.ben, self.olive)
        self.assertEqual(labels(), before)

        # Nor is a game refused for it.
        self.leave_out(self.ben, *self.session.ingredients)
        self.assertEqual(labels(), before)

    def test_no_answer_changes_for_whoever_manages_the_session(self):
        self.ana.is_admin = True
        for n in range(24):
            self.make_ingredient(self.session, f"i{n}", allergens_checked=True)
        anas = self.make_pan(self.ana, self.session, [self.olive], minutes_ago=2)
        bens = self.make_pan(self.ben, self.session, [self.potato], minutes_ago=1)
        trade = trade_between(bens, anas)
        assert trade is not None
        hour = {"ingredient_id": self.olive.id, "ingredient_name": "Olive"}
        for event_type, data in (("pan_swap", trade.data), ("ingredient_of_the_hour", hour)):
            db.session.add(Event(session_id=self.session.id, event_type=event_type, message="", data=dict(data)))
        db.session.commit()
        Bingo(random.Random(1)).start(self.session, None)
        db.session.commit()
        before = self.answers(self.ana)
        self.assertIn("pan_swap", before["/events?session_key=s1"])

        for ingredient in list(self.session.ingredients):
            answer = self.call("PUT", f"/ingredients/{ingredient.id}/left-out", self.ben)
            self.assertEqual((answer.status_code, answer.data), (204, b""))

        after = self.answers(self.ana)
        for path, answer in before.items():
            with self.subTest(path):
                self.assertEqual(after[path], answer)
        counts = self.call("GET", "/ingredients/available-counts", self.ben, query=self.query).json
        self.assertEqual((counts["fill_count"], counts["sauce_count"]), (0, 0))

    def test_no_name_and_no_word_of_it_is_in_what_a_round_says(self):
        self.leave_out(self.ben, self.olive, self.potato, self.pesto)
        body = {"round_id": str(uuid.uuid4()), "user_ids": [self.ana.id, self.ben.id]}

        answer = self.call("POST", "/pans/round", self.ana, body, self.query)

        self.assertEqual(len(answer.json["skipped"]), 1)
        for word in ("left_out", "leaves out"):
            self.assertNotIn(word, json.dumps(answer.json))
            self.assertNotIn(word, self.call("GET", "/events", self.ana, query=self.query).get_data(as_text=True))


class LeftOutApiTest(LeftOutTest):
    def test_it_is_marked_in_the_users_own_list_apart_from_the_diet_and_undone_again(self):
        nora = self.make_user("nora", nuts=False)
        corn = self.make_ingredient(self.session, "Corn")

        def listed(ingredient: Ingredient) -> tuple[bool, bool, bool]:
            answer = self.call("GET", "/ingredients", nora, query=self.query).json
            [found] = [item for item in answer if item["id"] == ingredient.id]
            return found["left_out"], found["applicable"], found["awaits_check"]

        for ingredient, before in ((self.olive, (False, True, False)), (corn, (False, False, True))):
            with self.subTest(ingredient.name):
                self.assertEqual(listed(ingredient), before)
                for _ in range(2):
                    left_out = self.call("PUT", f"/ingredients/{ingredient.id}/left-out", nora)
                    self.assertEqual(left_out.status_code, 204)
                self.assertEqual(listed(ingredient), (True, False, False))
                for _ in range(2):
                    taken_back = self.call("DELETE", f"/ingredients/{ingredient.id}/left-out", nora)
                    self.assertEqual(taken_back.status_code, 204)
                self.assertEqual(listed(ingredient), before)

    def test_unknown_ingredients_closed_sessions_and_strangers(self):
        for method in ("PUT", "DELETE"):
            with self.subTest(method):
                self.assertEqual(self.call(method, "/ingredients/999/left-out", self.ana).status_code, 404)
                self.assertEqual(self.call(method, f"/ingredients/{self.olive.id}/left-out").status_code, 401)
        self.session.active = False
        db.session.commit()
        for method in ("PUT", "DELETE"):
            refused = self.call(method, f"/ingredients/{self.olive.id}/left-out", self.ana)
            self.assertEqual(
                (refused.status_code, refused.json["errors"][0]["code"]), (409, "api_error_code.session_closed")
            )

    def test_somebody_who_has_not_rolled_yet_may_too_and_joins_nothing_by_it(self):
        cleo = self.make_user("cleo")

        self.assertEqual(self.call("PUT", f"/ingredients/{self.olive.id}/left-out", cleo).status_code, 204)

        self.assertNotIn(self.session, cleo.sessions)
