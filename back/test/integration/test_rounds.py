import random
import uuid
from collections.abc import Collection
from datetime import datetime
from typing import Any

from back.src.driver.database import db
from back.src.entity.achievement import AchievementKey
from back.src.entity.event import Event
from back.src.entity.ingredient import Ingredient, IngredientType
from back.src.entity.pan import Pan
from back.src.entity.preparation_type import PreparationType
from back.src.entity.user import User
from back.src.entity.user_achievement_progress import UserAchievementProgress
from back.src.interactor.achievement_evaluator import AchievementEvaluator, Audience, History
from back.src.interactor.achievements import Achievements
from back.src.interactor.cheese_strike import CheeseStrike
from back.src.interactor.event_data import CheeseStrikeData
from back.src.interactor.event_evaluator import EventEvaluator, Triggered
from back.src.interactor.event_evaluators.cheese_strike_evaluator import CheeseStrikeEvaluator
from back.src.interactor.event_evaluators.golden_pan_evaluator import GoldenPanEvaluator
from back.src.interactor.event_evaluators.pan_swap_evaluator import PanSwapEvaluator
from back.src.interactor.events import Events
from back.src.interactor.facts import Fact
from back.src.interactor.pan_roll import PanRoll, RollError, RollOptions, RollOutcome
from back.src.interactor.rounds import MAX_ROUND, RoundError, Rounds
from back.src.interactor.sessions import ClosedSessionError, Sessions
from back.test.support import AppTest

FILL, SAUCE = IngredientType.FILL, IngredientType.SAUCE
CATEGORIES = ("meat", "vegetarian", "vegan", "fish")
ALLERGENS = ("histamine", "fructose", "lactose", "gluten", "nuts", "egg", "shellfish")
OPTIONS = RollOptions(num_fill=2, num_sauce=1)


def new_id() -> str:
    return str(uuid.uuid4())


def may_eat(user: User, ingredient: Ingredient) -> bool:
    """The rule written down a second time, straight from the glossary, to hold ``Diet`` to."""
    eats = {"vegan"}
    if user.meat or user.vegetarian or not user.vegan:
        eats.add("vegetarian")
    if user.meat:
        eats.add("meat")
    if user.fish:
        eats.add("fish")
    avoids = [allergen for allergen in ALLERGENS if not getattr(user, allergen)]
    if any(getattr(ingredient, category) and category not in eats for category in CATEGORIES):
        return False
    return not avoids or (ingredient.allergens_checked and not any(getattr(ingredient, a) for a in avoids))


class RoundTest(AppTest):
    def setUp(self):
        super().setUp()
        self.host = self.make_user("host")
        self.session = self.make_session("s1", creator=self.host)

    def member(self, name: str, **diet) -> User:
        user = self.make_user(name, **diet)
        Sessions().join(user, self.session)
        db.session.commit()
        return user

    def rounds(self, evaluators: Collection[EventEvaluator] = (), seed: int = 1) -> Rounds:
        """Without events of its own accord, unless ``evaluators`` are given."""
        rng = random.Random(seed)
        achievements = Achievements(one_transaction=True)
        return Rounds(rng, PanRoll(rng, events=Events(tuple(evaluators)), achievements=achievements))

    def roll(self, *users: User, evaluators: Collection[EventEvaluator] = (), options=OPTIONS, seed: int = 1):
        round_ = self.rounds(evaluators, seed).roll(
            self.host, self.session, new_id(), [user.id for user in users], options
        )
        db.session.commit()
        return round_

    def pantry(self) -> None:
        for n in range(3):
            self.make_ingredient(self.session, f"Leek {n}", allergens_checked=True)
        self.make_ingredient(self.session, "Salsa", SAUCE, allergens_checked=True)

    def announced(self) -> list[Event]:
        return db.session.query(Event).filter_by(event_type="round").all()

    def assert_refused(self, kind: RoundError.Kind, users: Collection[User]) -> None:
        with self.recorded_writes() as writes, self.assertRaises(RoundError) as raised:
            self.rounds().roll(self.host, self.session, new_id(), [user.id for user in users], OPTIONS)
        self.assertEqual((raised.exception.kind, writes), (kind, []))


class ServedTest(RoundTest):
    def test_everyone_ticked_gets_a_pan_of_their_own_by_their_own_diet(self):
        meat = self.make_ingredient(self.session, "Bacon", meat=True)
        fish = self.make_ingredient(self.session, "Tuna", fish=True)
        cheese = self.make_ingredient(self.session, "Gouda", vegetarian=True)
        leek = self.make_ingredient(self.session, "Leek", vegan=True, allergens_checked=True)
        eaters = {
            self.member("meat", meat=True): {meat.id, cheese.id, leek.id},
            self.member("fish", fish=True): {fish.id, cheese.id, leek.id},
            self.member("vegan", vegetarian=False): {leek.id},
            # Only the leek is checked.
            self.member("no lactose", meat=True, lactose=False): {leek.id},
        }
        self.member("unticked", meat=True)

        round_ = self.roll(*eaters, options=RollOptions(num_fill=9, num_sauce=0))

        self.assertEqual(
            {outcome.pan.user_id: {i.id for i in outcome.pan.ingredients} for outcome in round_.outcomes},
            {user.id: allowed for user, allowed in eaters.items()},
        )
        self.assertEqual((round_.skipped, db.session.query(Pan).count()), ([], len(eaters)))

    def test_nobody_ever_gets_what_they_may_not_eat(self):
        """Random tables, with every event on, against a second writing of the rule; trades included."""
        rng = random.Random(20261224)
        served = skipped = trades = 0
        for trade in ("pan_swap", "sauce_roulette"):
            Events().configure(trade, enabled=True, frequency_minutes=0)
        for table in range(12):
            session = self.make_session(f"table {table}", creator=self.host)
            for n in range(rng.randint(3, 14)):
                category = {rng.choice(CATEGORIES): True}
                contains = {allergen: rng.random() < 0.15 for allergen in ALLERGENS}
                kind = rng.choice((FILL, FILL, SAUCE))
                self.make_ingredient(
                    session, f"i{n}", kind, allergens_checked=rng.random() < 0.6, **category, **contains
                )
            eaters = []
            for n in range(6):
                diet = {flag: rng.random() < 0.5 for flag in CATEGORIES}
                tolerates = {allergen: rng.random() < 0.85 for allergen in ALLERGENS}
                eater = self.make_user(f"{table}-{n}", add_ingredient_of_the_hour=n % 2 == 0, **diet, **tolerates)
                Sessions().join(eater, session)
                eaters.append(eater)
            db.session.commit()
            for _ in range(2):
                try:
                    round_ = Rounds(rng).roll(self.host, session, new_id(), [eater.id for eater in eaters], OPTIONS)
                except RoundError:
                    # Nobody may have been able to eat anything.
                    drawable = session.ingredients
                    self.assertFalse(any(may_eat(eater, i) for eater in eaters for i in drawable))
                    break
                db.session.commit()
                pans = {pan.id: pan for pan in session.pans}
                for outcome in round_.outcomes:
                    eater = db.session.get_one(User, outcome.pan.user_id)
                    self.assertEqual([i.name for i in outcome.pan.ingredients if not may_eat(eater, i)], [])
                    for event in outcome.events:
                        if event.event_type in ("pan_swap", "sauce_roulette"):
                            trades += 1
                            data: dict[str, Any] = event.data or {}
                            for user_key, pan_key in (("pan1_user_id", "pan2_id"), ("pan2_user_id", "pan1_id")):
                                getter = db.session.get_one(User, data[user_key])
                                self.assertTrue(all(may_eat(getter, i) for i in pans[data[pan_key]].ingredients))
                for person in round_.skipped:
                    self.assertFalse(any(may_eat(person.user, i) for i in session.ingredients))
                served, skipped = served + len(round_.outcomes), skipped + len(round_.skipped)
        # Or the test proved nothing.
        self.assertTrue(served > 50 and skipped > 5 and trades > 3, (served, skipped, trades))

    def test_xp_and_achievements_are_the_eaters_not_the_hosts(self):
        self.pantry()
        ana, ben = self.member("ana"), self.member("ben")

        round_ = self.roll(ana, ben)

        db.session.expire_all()
        earned = {outcome.pan.user_id: outcome.reward.xp_gained for outcome in round_.outcomes}
        self.assertTrue(all(earned.values()))
        self.assertEqual({user.id: user.experience_points for user in (ana, ben)}, earned)
        self.assertTrue(any(outcome.achievements for outcome in round_.outcomes))
        self.assertEqual((self.host.experience_points, self.host.achievements), (0, []))

    def test_pans_loaded_once_judge_as_if_loaded_for_every_roll(self):
        """Achievements share what they load across a round; the same rolls judged one by one agree."""
        self.pantry()
        users = [self.member(name, experience_points=40) for name in "abcde"]
        for user in users[:3]:
            self.make_pan(user, self.session, list(self.session.ingredients)[:3], minutes_ago=30)
        db.session.commit()

        def judged(**kwargs) -> tuple[list, dict, dict]:
            rng = random.Random(5)
            events = Events([PanSwapEvaluator()])
            pan_roll = PanRoll(rng, events=events, achievements=Achievements(**kwargs))
            outcomes = []
            for _ in range(3):
                for user in users:
                    rolled = pan_roll.roll(user, self.session.key, OPTIONS)
                    unlocked = sorted(a.key or "" for a in rolled.achievements)
                    level = rolled.pan.reached_level and rolled.pan.reached_level.id
                    outcomes.append((unlocked, rolled.reward.xp_gained, level, len(rolled.events)))
            db.session.expire_all()
            held = {user.name: sorted(a.key or "" for a in user.achievements) for user in users}
            # Rounded: how long a pan has been the last grows with every millisecond.
            progress = {
                (row.user_id, row.achievement_id): round(row.progress_value, 3)
                for row in db.session.query(UserAchievementProgress)
            }
            db.session.rollback()
            return outcomes, held, progress

        apart = judged()
        self.assertTrue(all(any(outcome[n] for outcome in apart[0]) for n in range(4)) and apart[2], apart[0])
        self.assertEqual(judged(one_transaction=True), apart)

    def test_every_member_is_judged_by_the_pans_there_are_by_then(self):
        self.pantry()
        users = [self.member(name) for name in "abc"]
        self.make_pan(users[0], self.make_session("elsewhere"), [])
        judged = []

        class Counts(AchievementEvaluator):
            def audience(self, fact: Fact) -> Audience:
                return "session_members"

            def progress(self, history: History) -> float:
                ids = [sorted(pan.id for pan in pans) for pans in (history.own_pans, history.session_pans)]
                judged.append((history.subject.id, *ids))
                return 0.0

        achievements = Achievements({AchievementKey.first_blood: Counts()}, one_transaction=True)
        pan_roll = PanRoll(random.Random(1), events=Events(()), achievements=achievements)
        Rounds(random.Random(1), pan_roll).roll(self.host, self.session, new_id(), [u.id for u in users], OPTIONS)

        pans = db.session.query(Pan).order_by(Pan.id).all()
        there = [pan for pan in pans if pan.session_id == self.session.id]
        members = sorted(user.id for user in self.session.members)
        expected = [
            (
                member,
                [pan.id for pan in pans if pan.user_id == member and (pan not in there or pan in there[:n])],
                [pan.id for pan in there[:n]],
            )
            for n in (1, 2, 3)
            for member in members
        ]
        self.assertEqual(judged, expected)

    def test_the_order_is_drawn(self):
        self.pantry()
        users = [self.member(name) for name in "abcd"]

        firsts = {self.roll(*users, seed=seed).outcomes[0].pan.user_id for seed in range(8)}

        self.assertGreater(len(firsts), 1)

    def test_ten_people_cost_no_more_statements_than_measured(self):
        self.pantry()
        users = [self.member(f"user {n}") for n in range(10)]

        with self.recorded_statements() as statements:
            self.rounds().roll(self.host, self.session, new_id(), [user.id for user in users], OPTIONS)

        self.assert_at_most(549, statements)


class SkippedTest(RoundTest):
    def test_whoever_has_nothing_to_draw_is_skipped_and_the_others_are_served(self):
        self.make_ingredient(self.session, "Bacon", meat=True)
        self.make_ingredient(self.session, "Gouda", vegetarian=True)
        self.make_ingredient(self.session, "Fondue", SAUCE, vegetarian=True)
        ana = self.member("ana", meat=True)
        vegan = self.member("vegan", vegetarian=False)
        # Bacon is out for ben either way; the other two only lack the check.
        ben = self.member("ben", nuts=False)

        round_ = self.roll(ana, vegan, ben)

        self.assertEqual([outcome.pan.user_id for outcome in round_.outcomes], [ana.id])
        self.assertEqual({(p.user.name, p.unchecked) for p in round_.skipped}, {("vegan", 0), ("ben", 2)})

    def test_with_nobody_served_there_is_no_round(self):
        self.make_ingredient(self.session, "Bacon", meat=True)
        self.assert_refused(RoundError.Kind.NOBODY_SERVED, [self.member("ana")])
        self.assert_refused(RoundError.Kind.NOBODY_SERVED, [self.member("ben", nuts=False)])
        self.make_ingredient(self.session, "Leek")
        cleo = self.member("cleo", nuts=False)

        self.assert_refused(RoundError.Kind.NOTHING_CHECKED, [cleo])

    def test_the_event_names_who_got_a_pan_and_nobody_else(self):
        self.pantry()
        self.make_ingredient(self.session, "Bacon", meat=True)
        ana = self.member("ana")
        ben = self.member("ben", **dict.fromkeys(ALLERGENS, False))
        for ingredient in self.session.ingredients:
            ingredient.allergens_checked = False
        db.session.commit()

        round_ = self.roll(ana, ben)

        pans = [{"user_id": ana.id, "pan_id": round_.outcomes[0].pan.id}]
        (event,) = self.announced()
        data = dict(event.data or {})
        self.assertTrue(data.pop("round_id"))
        self.assertEqual(data, {"user_id": self.host.id, "user_name": "host", "count": 1, "pans": pans})
        self.assertNotIn("ben", event.message)

    def test_every_round_is_announced_after_its_pans_and_whatever_is_switched_off(self):
        self.pantry()
        ana = self.member("ana")
        Events().configure("round", enabled=False, frequency_minutes=600)

        rounds = [self.roll(ana), self.roll(ana)]

        for event, round_ in zip(self.announced(), rounds, strict=True):
            self.assertGreaterEqual(event.created_at, round_.outcomes[-1].pan.timestamp)


class RefusedTest(RoundTest):
    def test_only_members_are_rolled_for(self):
        self.pantry()

        self.assert_refused(RoundError.Kind.NOT_A_MEMBER, [self.member("ana"), self.make_user("stranger")])

    def test_a_closed_session_takes_no_round(self):
        self.pantry()
        ana = self.member("ana")
        self.session.active = False
        db.session.commit()

        with self.recorded_writes() as writes, self.assertRaises(ClosedSessionError):
            self.rounds().roll(self.host, self.session, new_id(), [ana.id], OPTIONS)
        self.assertEqual(writes, [])

    def test_a_round_asked_for_again_rolls_nothing(self):
        self.pantry()
        ana, round_id = self.member("ana"), new_id()
        self.rounds().roll(self.host, self.session, round_id, [ana.id], OPTIONS)
        db.session.commit()
        elsewhere = self.make_session("s2", creator=self.host)
        # The answer may be asked for once the session is closed.
        for active in (True, False):
            self.session.active = active
            db.session.commit()
            with self.recorded_writes() as writes, self.assertRaises(RoundError) as raised:
                self.rounds().roll(self.host, self.session, round_id, [ana.id], OPTIONS)
            self.assertEqual((raised.exception.kind, writes), (RoundError.Kind.ALREADY_ROLLED, []))

        Sessions().join(ana, elsewhere)
        self.make_ingredient(elsewhere, "Leek")
        self.assertEqual(len(self.rounds().roll(self.host, elsewhere, round_id, [ana.id], OPTIONS).outcomes), 1)

    def test_any_other_error_fails_the_round(self):
        self.pantry()

        with self.assertRaises(RollError):
            self.roll(self.member("ana"), options=RollOptions(preparation_type_id=999))

    def test_a_failure_at_the_seventh_person_leaves_nothing_behind(self):
        self.pantry()
        users = [self.member(f"user {n}") for n in range(8)]

        class BreaksAtTheSeventh(PanRoll):
            rolls = 0

            def roll(
                self, user: User, session_key: str, options: RollOptions, roll_id: str | None = None
            ) -> RollOutcome:
                self.rolls += 1
                if self.rolls == 7:
                    raise RuntimeError("broken")
                return super().roll(user, session_key, options)

        with self.assertRaises(RuntimeError):
            Rounds(pan_roll=BreaksAtTheSeventh()).roll(
                self.host, self.session, new_id(), [u.id for u in users], OPTIONS
            )
        # As the endpoint does with whatever a request leaves uncommitted.
        db.session.rollback()

        self.assertEqual((db.session.query(Pan).count(), db.session.query(Event).count()), (0, 0))
        self.assertEqual({(u.experience_points, len(u.achievements)) for u in users}, {(0, 0)})


class ChaosInARoundTest(RoundTest):
    """What the events do is theirs to test; here, that a round's rolls follow one another as any others."""

    def setUp(self):
        super().setUp()
        self.pantry()
        self.users = [self.member(name) for name in "abcdefg"]

    def test_a_golden_pan_found_in_the_round_goes_to_the_next_in_it(self):
        round_ = self.roll(*self.users, evaluators=[GoldenPanEvaluator()])

        # The fifth pan of the session is the first that may turn one up.
        self.assertEqual([o.pan.golden for o in round_.outcomes], [False] * 5 + [True, False])
        self.assertEqual([len(o.events) for o in round_.outcomes], [0] * 4 + [1, 0, 0])

    def test_a_golden_pan_waiting_before_the_round_goes_to_the_first_who_did_not_find_it(self):
        finder = self.users[0]
        data = {"user_id": finder.id, "user_name": finder.name}
        db.session.add(Event(session_id=self.session.id, event_type="golden_pan", message="", data=data))
        db.session.commit()

        for seed in range(4):
            round_ = self.rounds(seed=seed).roll(self.host, self.session, new_id(), [u.id for u in self.users], OPTIONS)
            others = [o.pan for o in round_.outcomes if o.pan.user_id != finder.id]
            self.assertEqual([pan.golden for pan in others], [True] + [False] * 5)
            db.session.rollback()

    def test_a_strike_called_in_the_round_takes_the_cheese_of_those_after_it(self):
        strike = CheeseStrike(lambda: datetime.now())
        options = RollOptions(num_fill=1, num_sauce=1, roll_cheese=True)

        round_ = self.roll(*self.users, evaluators=[CheeseStrikeEvaluator(strike)], options=options)

        self.assertEqual([o.pan.rolled_cheese for o in round_.outcomes], [True] * 5 + [False] * 2)
        self.assertEqual([o.pan.cheese_on_strike for o in round_.outcomes], [False] * 5 + [True] * 2)

    def test_a_pan_of_the_round_is_swapped_only_once(self):
        # Without the pause between swaps, which would end them after the first.
        Events().configure("pan_swap", enabled=True, frequency_minutes=0)

        round_ = self.roll(*self.users[:6], evaluators=[PanSwapEvaluator()])

        swaps = [event.data or {} for outcome in round_.outcomes for event in outcome.events]
        pans = [outcome.pan.id for outcome in round_.outcomes]
        # Each pan changes hands once.
        self.assertEqual([(s["pan2_id"], s["pan1_id"]) for s in swaps], list(zip(pans[::2], pans[1::2], strict=True)))

    def test_every_event_of_the_round_comes_before_the_round_itself(self):
        class Always(EventEvaluator):
            event_type = "always"

            def evaluate(self, fact) -> Triggered:
                return Triggered("It happened", CheeseStrikeData(minutes=1))

        self.roll(*self.users, evaluators=[Always()])

        types = [event.event_type for event in Events().pending(self.session, self.host)]
        self.assertEqual(types, ["round", "always"])


class RoundApiTest(RoundTest):
    def post(self, user: User | None, user_ids: list, **body):
        return self.call(
            "POST",
            "/pans/round",
            user,
            body={"round_id": new_id(), "user_ids": user_ids, **body},
            query={"session_key": self.session.key},
        )

    def test_the_host_hears_of_the_pans_and_of_who_got_none(self):
        self.make_ingredient(self.session, "Bacon", meat=True)
        self.make_ingredient(self.session, "Leek")
        ana, ben = self.member("ana"), self.member("ben", egg=False)

        response = self.post(self.host, [ana.id, ben.id], num_fill=1, num_sauce=0)

        self.assertEqual(response.status_code, 200)
        self.assertEqual([pan["author"]["name"] for pan in response.json["pans"]], ["ana"])
        self.assertEqual([(s["user"]["name"], s["unchecked"]) for s in response.json["skipped"]], [("ben", 1)])

    def test_nobody_else_hears_who_got_none_or_why(self):
        self.pantry()
        ana, ben = self.member("ana"), self.member("ben", meat=False, vegetarian=False, egg=False)
        for ingredient in self.session.ingredients:
            ingredient.allergens_checked = False
        db.session.commit()
        self.assertEqual(self.post(self.host, [ana.id, ben.id]).json["skipped"][0]["unchecked"], 4)

        for path in ("/events", "/stats", "/pans", "/sessions/recap"):
            answer = self.call("GET", path, ana, query={"session_key": self.session.key}).get_data(as_text=True)
            self.assertNotIn("skipped", answer)
            self.assertNotIn('"unchecked"', answer)
            self.assertNotIn("tolerat", answer)
        (event,) = self.call("GET", "/events", ana, query={"session_key": self.session.key}).json[:1]
        self.assertEqual(set(event["data"]), {"user_id", "user_name", "count", "pans", "round_id"})
        self.assertEqual([entry["user_id"] for entry in event["data"]["pans"]], [ana.id])

    def test_only_whoever_manages_the_session_rolls_a_round(self):
        self.pantry()
        ana, admin = self.member("ana"), self.make_user("admin", is_admin=True)

        with self.recorded_writes() as writes:
            self.assertEqual(self.post(ana, [ana.id]).status_code, 403)
            self.assertEqual(self.post(None, [ana.id]).status_code, 401)
        self.assertEqual(writes, [])
        self.assertEqual(self.post(admin, [ana.id]).status_code, 200)

    def test_a_round_has_one_to_twenty_people_each_once(self):
        ana = self.member("ana")

        for user_ids in ([], [ana.id, ana.id], list(range(1, MAX_ROUND + 2)), ["x"]):
            self.assertEqual(self.post(self.host, user_ids).status_code, 400, user_ids)

    def test_twenty_one_members_are_refused_and_twenty_served(self):
        self.pantry()
        members = [self.member(f"user {n}").id for n in range(MAX_ROUND + 1)]

        with self.recorded_writes() as writes:
            self.assertEqual(self.post(self.host, members).status_code, 400)
        self.assertEqual(writes, [])
        self.assertEqual(len(self.post(self.host, members[1:]).json["pans"]), MAX_ROUND)

    def test_the_answer_lost_the_same_round_is_not_rolled_twice(self):
        self.pantry()
        ana, ben = self.member("ana"), self.member("ben")
        round_id = new_id()

        first = self.post(self.host, [ana.id, ben.id], round_id=round_id)
        again = self.post(self.host, [ana.id, ben.id], round_id=round_id)

        self.assertEqual((first.status_code, again.status_code), (200, 409))
        self.assertEqual(again.json["errors"][0]["code"], "api_error_code.round_already_rolled")
        self.assertEqual(db.session.query(Pan).count(), 2)

    def test_whoever_may_roll_learns_who_an_earlier_round_served(self):
        self.pantry()
        ana = self.member("ana")
        skipped = self.member("skipped", nuts=False)
        db.session.query(Ingredient).update({"allergens_checked": False})
        db.session.commit()
        round_id = new_id()
        query = {"session_key": self.session.key, "round_id": round_id}

        self.assertEqual(
            self.call("GET", "/pans/round", self.host, query=query).json, {"rolled": False, "user_ids": []}
        )
        self.post(self.host, [ana.id, skipped.id], round_id=round_id)

        found = {"rolled": True, "user_ids": [ana.id]}
        self.assertEqual(self.call("GET", "/pans/round", self.host, query=query).json, found)
        self.assertEqual(self.call("GET", "/pans/round", ana, query=query).status_code, 403)

    def test_the_options_reach_every_pan_as_they_do_a_roll_of_ones_own(self):
        self.pantry()
        ana = self.member("ana")
        own = PreparationType(name="Pancake", session_id=self.session.id)
        db.session.add(own)
        db.session.commit()
        query = {"session_key": self.session.key}

        def rolled(**body) -> list[dict]:
            alone = self.call("POST", "/pans/generate", ana, body=body, query=query).json["pan"]
            return [alone, *self.post(self.host, [ana.id], **body).json["pans"]]

        for pan in rolled(preparation_type_id=own.id):
            self.assertEqual((pan["preparation_type"]["id"], pan["rolled_preparation_type"]), (own.id, False))
        for pan in rolled(roll_prep_type=True, roll_cheese=True, num_fill=1, num_sauce=0):
            self.assertEqual((pan["rolled_preparation_type"], pan["rolled_cheese"]), (True, True))
            self.assertEqual(len(pan["ingredients"]), 1)
        for pan in rolled():
            self.assertEqual((pan["rolled_preparation_type"], pan["rolled_cheese"]), (False, False))

    def test_the_modules_errors_say_what_the_host_can_do(self):
        self.make_ingredient(self.session, "Leek")
        ana, ben = self.member("ana", nuts=False), self.member("ben")
        stranger = self.make_user("stranger")

        def error(user_ids: list, **body) -> tuple[int, str]:
            response = self.post(self.host, user_ids, **body)
            return response.status_code, response.json["errors"][0]["code"].removeprefix("api_error_code.")

        self.assertEqual(error([ana.id]), (409, "round_unchecked"))
        self.assertEqual(error([ben.id], num_fill=0), (409, "nobody_served"))
        self.assertEqual(error([stranger.id]), (400, "incorrect_parameters"))
        self.assertEqual(error([ben.id], preparation_type_id=999), (404, "resource_not_found"))
        self.session.active = False
        db.session.commit()
        self.assertEqual(error([ben.id]), (409, "session_closed"))
