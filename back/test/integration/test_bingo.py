import random
from collections.abc import Collection, Sequence
from unittest import mock

from sqlalchemy import func, select

from back.src.driver.database import db
from back.src.entity.bingo_card import BingoCard
from back.src.entity.bingo_game import BingoGame, BingoSize
from back.src.entity.event import Event
from back.src.entity.ingredient import Ingredient, IngredientType
from back.src.entity.pan import Pan
from back.src.entity.user import User
from back.src.interactor.achievements import Achievements
from back.src.interactor.bingo import Bingo, BingoError, Card, labels_on_a_card, lines
from back.src.interactor.events import Events
from back.src.interactor.pan_roll import PanRoll, RollOptions
from back.src.interactor.pans import Pans
from back.src.interactor.rounds import Rounds
from back.src.interactor.sessions import ClosedSessionError, Sessions
from back.test.support import AppTest

FILL, SAUCE = IngredientType.FILL, IngredientType.SAUCE
ONE_FILL = RollOptions(num_fill=1, num_sauce=0)
CENTRE, LABELS, LINES = 12, labels_on_a_card(5), lines(5)
SIZES: tuple[BingoSize, ...] = (5, 6, 7)


class BingoTest(AppTest):
    """A table with 30 vegan fills "i0" to "i29" that everybody can draw."""

    def setUp(self):
        super().setUp()
        self.host = self.make_user("Host")
        self.session = self.make_session("s1", creator=self.host)
        self.shelf = [self.make_ingredient(self.session, f"i{n}") for n in range(30)]

    def member(self, name: str, **diet) -> User:
        user = self.make_user(name, **diet)
        Sessions().join(user, self.session)
        db.session.commit()
        return user

    def start(self, seed: int = 1, replaces: str | None = None, size: BingoSize = 5) -> BingoGame:
        game = Bingo(random.Random(seed)).start(self.session, replaces, size)
        db.session.commit()
        return game

    @property
    def game(self) -> BingoGame:
        assert self.session.bingo_game is not None
        return self.session.bingo_game

    def roll(self, user: User, *ingredients: Ingredient) -> Pan:
        """A roll that brings exactly these."""
        with mock.patch.object(PanRoll, "_choose_ingredients", return_value=list(ingredients)):
            outcome = PanRoll(random.Random(1), events=Events(())).roll(user, self.session.key, ONE_FILL)
        db.session.commit()
        self.outcome = outcome
        return outcome.pan

    def card(self, user: User) -> Card:
        card = Bingo().card(self.game, user)
        assert card is not None
        return card

    def marked(self, user: User) -> list[str]:
        return sorted(cell.label for cell in self.card(user).cells if cell.marked and cell.label is not None)

    def in_line(self, user: User, line: Sequence[int]) -> list[Ingredient]:
        """The ingredients a pan needs to fill the line of the user's card."""
        cells = self.card(user).cells
        by_name = {ingredient.name: ingredient for ingredient in self.session.ingredients}
        return [by_name[cells[cell].label] for cell in line if cells[cell].label is not None]

    def announced(self) -> list[Event]:
        return db.session.query(Event).filter_by(event_type="bingo").order_by(Event.id).all()

    def assert_refused(self, kind: BingoError.Kind, replaces: str | None = None, size: BingoSize = 5) -> None:
        with self.recorded_writes() as writes, self.assertRaises(BingoError) as raised:
            Bingo().start(self.session, replaces, size)
        self.assertEqual((raised.exception.kind, writes), (kind, []))


class DealtTest(BingoTest):
    def test_every_member_gets_a_card_of_24_different_labels_around_a_free_centre(self):
        guests = [self.member("Ana"), self.member("Ben", seated=True)]
        self.make_user("Stranger")

        self.start()

        cards = Bingo().cards(self.game)
        self.assertEqual([card.user.id for card in cards], [guest.id for guest in guests])
        for card in cards:
            labels = [cell.label for cell in card.cells]
            self.assertEqual((len(labels), labels[CENTRE], len(set(labels))), (25, None, 25))
            self.assertEqual([cell.marked for cell in card.cells], [n == CENTRE for n in range(25)])
            self.assertEqual((card.lines, card.won_turn), ([], None))
        self.assertNotEqual(cards[0].cells, cards[1].cells)

    def test_the_same_seed_deals_the_same_cards(self):
        ana = self.member("Ana")
        first = [cell.label for cell in (self.start(seed=7), self.card(ana))[1].cells]
        again = [cell.label for cell in (self.start(seed=7, replaces=self.game.key), self.card(ana))[1].cells]
        other = [cell.label for cell in (self.start(seed=8, replaces=self.game.key), self.card(ana))[1].cells]

        self.assertEqual(first, again)
        self.assertNotEqual(first, other)

    def test_labels_are_what_somebody_at_the_table_can_draw(self):
        self.make_ingredient(self.session, "Bacon", meat=True)
        self.make_ingredient(self.session, "Tuna", fish=True)
        self.make_ingredient(self.session, "Salsa", SAUCE)
        self.make_ingredient(self.session, "Gone", available=False)
        self.make_ingredient(self.session, "")
        self.make_ingredient(self.make_session("elsewhere"), "Leek")
        self.member("Ana", fish=True)
        self.member("Ben")

        labels = {label["name"] for label in self.start().labels}

        self.assertEqual(labels, {f"i{n}" for n in range(30)} | {"Tuna", "Salsa"})

    def test_an_unchecked_ingredient_is_a_label_only_if_somebody_avoids_no_allergen(self):
        self.member("Ana", nuts=False)
        self.assert_refused(BingoError.Kind.TOO_FEW_LABELS)
        self.member("Ben")

        self.assertEqual(len(self.start().labels), 30)

    def test_ingredients_of_the_same_name_are_one_label(self):
        same = [self.make_ingredient(self.session, name, kind) for name, kind in ((" Leek ", FILL), ("leek", SAUCE))]
        self.member("Ana")

        labels = [label for label in self.start().labels if label["key"] == "leek"]

        self.assertEqual(
            labels, [{"name": "Leek", "key": "leek", "ingredient_ids": [ingredient.id for ingredient in same]}]
        )

    def test_a_game_needs_24_labels(self):
        self.member("Ana")
        for ingredient in self.shelf[LABELS - 1 :]:
            ingredient.available = False
        # Nobody eats it, and the second name isn't another.
        self.make_ingredient(self.session, "Bacon", meat=True)
        self.make_ingredient(self.session, "I0")
        self.assert_refused(BingoError.Kind.TOO_FEW_LABELS)
        self.make_ingredient(self.session, "Leek")

        self.assertEqual(len(self.start().labels), LABELS)

    def test_a_closed_session_takes_no_game_and_no_card_but_keeps_the_game(self):
        ana = self.member("Ana")
        game = self.start()
        self.session.active = False
        db.session.commit()

        with self.recorded_writes() as writes:
            with self.assertRaises(ClosedSessionError):
                Bingo().start(self.session, game.key)
            with self.assertRaises(ClosedSessionError):
                Bingo().take(self.session, self.host)

        self.assertEqual(writes, [])
        self.assertEqual(len(self.card(ana).cells), 25)

    def test_whoever_came_later_asks_for_a_card_and_gets_one(self):
        self.member("Ben")
        self.start()
        ana = self.make_user("Ana")
        with self.recorded_writes() as writes:
            self.assertIsNone(Bingo().card(self.game, ana))
        self.assertEqual(writes, [])

        Bingo().take(self.session, ana)
        dealt = self.card(ana)
        Bingo().take(self.session, ana)

        self.assertEqual(self.card(ana), dealt)
        self.assertEqual(db.session.scalar(select(func.count(BingoCard.id))), 2)

    def test_without_a_game_there_is_no_card(self):
        with self.assertRaises(BingoError) as raised:
            Bingo().take(self.session, self.host)
        self.assertEqual(raised.exception.kind, BingoError.Kind.NO_GAME)


class MarkedTest(BingoTest):
    def setUp(self):
        super().setUp()
        self.ana, self.ben = self.member("Ana"), self.member("Ben")
        self.start()

    def labels(self, user: User) -> set[str]:
        return {cell.label for cell in self.card(user).cells if cell.label is not None}

    def test_a_rolled_pan_marks_its_ingredients_on_every_card(self):
        self.roll(self.ana, *self.shelf[:3])
        self.roll(self.ben, self.shelf[2], self.shelf[4])

        rolled = {"i0", "i1", "i2", "i4"}
        for user in (self.ana, self.ben):
            self.assertEqual(self.marked(user), sorted(rolled & self.labels(user)))
        self.assertEqual(self.game.turn, 2)

    def test_a_hand_picked_pan_marks_nothing_deals_nothing_and_is_no_turn(self):
        cleo = self.member("Cleo")
        picked = RollOptions(ingredient_ids=[ingredient.id for ingredient in self.shelf])

        PanRoll(random.Random(1)).roll(cleo, self.session.key, picked)

        self.assertEqual((self.marked(self.ana), self.game.turn), ([], 0))
        self.assertIsNone(Bingo().card(self.game, cleo))

    def test_a_roll_asked_for_again_counts_once(self):
        for _ in range(2):
            PanRoll(random.Random(1)).roll(self.ana, self.session.key, ONE_FILL, roll_id="0123456789abcdef")

        self.assertEqual(self.game.turn, 1)

    def test_a_pan_of_another_session_marks_nothing(self):
        elsewhere = self.make_session("elsewhere")
        self.make_ingredient(elsewhere, "i0")

        PanRoll(random.Random(1)).roll(self.ana, elsewhere.key, ONE_FILL)

        self.assertEqual((self.marked(self.ana), self.game.turn), ([], 0))

    def test_a_card_dealt_later_starts_without_the_marks_from_before(self):
        cleo = self.member("Cleo")
        self.roll(self.ana, *self.shelf[:15])
        Bingo().take(self.session, cleo)
        self.assertEqual(self.marked(cleo), [])

        self.roll(self.ana, *self.shelf[10:20])

        self.assertEqual(self.marked(cleo), sorted({f"i{n}" for n in range(10, 20)} & self.labels(cleo)))
        self.assertEqual(self.marked(self.ana), sorted({f"i{n}" for n in range(20)} & self.labels(self.ana)))

    def test_whoever_rolls_without_a_card_gets_one_that_already_counts_the_roll(self):
        self.roll(self.ana, *self.shelf[:15])
        dora = self.make_user("Dora")

        self.roll(dora, *self.shelf[15:])

        self.assertEqual(self.marked(dora), sorted({f"i{n}" for n in range(15, 30)} & self.labels(dora)))

    def test_another_ingredient_of_the_name_or_another_name_marks_nothing(self):
        renamed, twin = self.shelf[0], self.make_ingredient(self.session, "i1")
        renamed.name = "Leek"
        db.session.commit()

        self.roll(self.ana, renamed, twin)
        self.assertEqual(self.marked(self.ana), [])
        renamed.name = "I0 "
        db.session.commit()
        self.roll(self.ana, renamed)

        self.assertEqual([mark for mark in self.game.marked if mark], [2])

    def test_marks_stay_whatever_becomes_of_the_pan_and_the_ingredient(self):
        pan = self.roll(self.ana, *self.shelf[:12])
        marked = self.marked(self.ana)
        self.assertTrue(marked)

        Pans().delete(pan)
        self.shelf[0].name = "Leek"
        self.shelf[1].available = False
        self.ana.vegan = self.ana.nuts = False
        db.session.delete(self.shelf[2])
        db.session.commit()

        self.assertEqual(self.marked(self.ana), marked)
        # The next pan may get the deleted one's id.
        self.roll(self.ana, self.shelf[20])
        self.assertEqual(self.marked(self.ana), sorted({*marked, *({"i20"} & self.labels(self.ana))}))

    def test_a_label_no_roll_can_bring_any_more_has_run_out(self):
        self.shelf[0].name = "Leek"
        self.shelf[1].available = False
        db.session.delete(self.shelf[2])
        db.session.commit()

        for user in (self.ana, self.ben):
            ran_out = {cell.label for cell in self.card(user).cells if cell.ran_out}
            self.assertEqual(ran_out, {"i0", "i1", "i2"} & self.labels(user))

    def test_a_diet_that_changes_never_shows_on_a_card(self):
        cards = Bingo().cards(self.game)
        for user in (self.ana, self.ben):
            user.nuts = False
        db.session.commit()

        self.assertEqual(Bingo().cards(self.game), cards)


class WonTest(BingoTest):
    def setUp(self):
        super().setUp()
        self.ana, self.ben = self.member("Ana"), self.member("Ben")
        self.start()

    def test_there_are_twelve_lines_and_each_wins(self):
        self.assertEqual((len(LINES), {len(set(line)) for line in LINES}), (12, {5}))
        self.assertEqual(sum(CENTRE in line for line in LINES), 4)
        for line in LINES:
            self.start(replaces=self.game.key)
            *before, last = self.in_line(self.ana, line)
            self.roll(self.ana, *before)
            self.assertIsNone(self.card(self.ana).won_turn, line)
            self.roll(self.ana, last)
            self.assertEqual((self.card(self.ana).won_turn, self.card(self.ana).lines), (2, [line]))

    def test_a_win_is_announced_with_the_number_of_pans_and_told_to_the_roller(self):
        *before, last = self.in_line(self.ana, LINES[0])
        self.roll(self.ben, *before)
        self.assertEqual((self.announced(), self.outcome.events), ([], []))

        self.roll(self.ben, last)

        (event,) = self.announced()
        self.assertEqual(self.outcome.events, [event])
        winners = [{"user_id": self.ana.id, "user_name": "Ana"}]
        self.assertEqual(event.data, {"winners": winners, "pans": 2, "game": self.game.key})

    def test_all_who_get_there_with_the_same_pan_win_together(self):
        self.roll(self.ana, *self.shelf)

        (event,) = self.announced()
        self.assertEqual([winner["user_name"] for winner in (event.data or {})["winners"]], ["Ana", "Ben"])
        self.assertEqual(Bingo().winners(self.game), [(self.ana, 1), (self.ben, 1)])

    def test_play_goes_on_and_nobody_wins_twice(self):
        cleo = self.member("Cleo")
        self.roll(self.ana, *self.shelf)
        Bingo().take(self.session, cleo)

        self.roll(self.ana, *self.shelf)
        self.roll(self.ana, *self.shelf)

        self.assertEqual(
            [(user.name, turn) for user, turn in Bingo().winners(self.game)], [("Ana", 1), ("Ben", 1), ("Cleo", 2)]
        )
        self.assertEqual([(event.data or {})["pans"] for event in self.announced()], [1, 2])

    def test_a_win_stays_when_the_pan_is_deleted(self):
        pan = self.roll(self.ana, *self.in_line(self.ana, LINES[3]))
        Pans().delete(pan)
        db.session.commit()

        self.assertIsNotNone(self.card(self.ana).won_turn)

    def test_it_is_told_whatever_is_switched_off(self):
        Events().configure("bingo", enabled=False, frequency_minutes=600)

        self.roll(self.ana, *self.shelf)

        self.assertEqual(len(self.announced()), 1)

    def test_every_winner_gets_the_achievement_and_the_roller_hears_of_their_own(self):
        cleo = self.make_user("Cleo")
        self.roll(cleo, *self.in_line(self.ana, LINES[0]))
        keys = lambda user: {achievement.key for achievement in user.achievements}  # noqa: E731
        self.assertEqual(("bingo" in keys(self.ana), "bingo" in keys(cleo)), (True, False))
        self.assertNotIn("bingo", {achievement.key for achievement in self.outcome.achievements})

        self.roll(self.ben, *self.shelf)

        self.assertTrue(all("bingo" in keys(user) for user in (self.ana, self.ben, cleo)))
        self.assertIn("bingo", {achievement.key for achievement in self.outcome.achievements})


class SizeTest(BingoTest):
    """The same table with as many names as the largest card has cells."""

    def setUp(self):
        super().setUp()
        self.shelf += [self.make_ingredient(self.session, f"i{n}") for n in range(30, 49)]
        self.ana = self.member("Ana")

    def restart(self, size: BingoSize) -> None:
        running = self.session.bingo_game
        self.start(replaces=running.key if running is not None else None, size=size)

    def test_a_card_has_a_free_centre_only_where_its_middle_is_a_cell(self):
        layouts: tuple[tuple[BingoSize, int, list[int]], ...] = ((5, 24, [12]), (6, 36, []), (7, 48, [24]))
        for size, labels, free in layouts:
            with self.subTest(size):
                self.restart(size)
                card = self.card(self.ana)

                names = {cell.label for cell in card.cells if cell.label is not None}
                self.assertEqual((card.size, len(card.cells), len(names)), (size, size * size, labels))
                self.assertEqual([n for n, cell in enumerate(card.cells) if cell.label is None], free)
                self.assertEqual([n for n, cell in enumerate(card.cells) if cell.marked], free)

    def test_every_line_from_edge_to_edge_wins_and_nothing_less(self):
        for size in SIZES:
            straight = [
                *([row * size + n for n in range(size)] for row in range(size)),
                *([n * size + column for n in range(size)] for column in range(size)),
                [n * size + n for n in range(size)],
                [n * size + size - 1 - n for n in range(size)],
            ]
            for line in straight:
                with self.subTest(size=size, line=line):
                    self.restart(size)
                    *before, last = self.in_line(self.ana, line)
                    self.roll(self.ana, *before)
                    self.assertEqual((self.card(self.ana).lines, self.card(self.ana).won_turn), ([], None))
                    self.roll(self.ana, last)
                    self.assertEqual((self.card(self.ana).lines, self.card(self.ana).won_turn), ([tuple(line)], 2))

    def test_a_game_needs_as_many_labels_as_its_cards_have(self):
        sizes: tuple[tuple[BingoSize, int], ...] = ((6, 36), (7, 48))
        for size, needed in sizes:
            with self.subTest(size):
                for n, ingredient in enumerate(self.shelf):
                    ingredient.available = n < needed - 1
                db.session.commit()
                self.assert_refused(BingoError.Kind.TOO_FEW_LABELS, size=size)
                self.shelf[needed - 1].available = True
                db.session.commit()

                self.assertEqual(len(self.start(size=size).labels), needed)
                db.session.delete(self.game)
                db.session.commit()
                db.session.expire_all()

    def test_a_refused_size_leaves_the_running_game_alone(self):
        self.shelf[0].available = self.shelf[1].available = False
        key = self.start().key

        self.assert_refused(BingoError.Kind.TOO_FEW_LABELS, key, size=7)

        self.assertEqual((self.game.key, self.game.size), (key, 5))

    def test_a_card_dealt_later_has_the_size_of_the_game_and_none_of_its_marks(self):
        for size in SIZES:
            with self.subTest(size):
                self.restart(size)
                self.roll(self.ana, *self.shelf)
                late = self.make_user(f"Late {size}")
                Bingo().take(self.session, late)
                self.assertEqual((len(self.card(late).cells), self.marked(late)), (size * size, []))

                rolls = self.make_user(f"Rolls {size}")
                self.roll(rolls, *self.shelf)

                for user in (late, rolls):
                    self.assertEqual(len(self.marked(user)), labels_on_a_card(size))
                    self.assertEqual((len(self.card(user).lines), self.card(user).won_turn), (2 * size + 2, 2))

    def test_what_has_run_out_shows_at_its_place(self):
        gone = self.shelf[3]
        for size in SIZES:
            with self.subTest(size):
                gone.available = True
                db.session.commit()
                self.restart(size)
                gone.available = False
                db.session.commit()

                cells = self.card(self.ana).cells
                self.assertEqual([cell.ran_out for cell in cells], [cell.label == gone.name for cell in cells])


class ReplacedTest(BingoTest):
    def test_a_new_game_replaces_the_old_one_and_has_to_name_it(self):
        ana = self.member("Ana")
        first = self.start().key
        self.roll(ana, *self.shelf)

        self.assert_refused(BingoError.Kind.ALREADY_STARTED)
        second = self.start(replaces=first).key
        self.assert_refused(BingoError.Kind.ALREADY_STARTED, first)

        self.assertNotEqual(first, second)
        self.assertEqual((self.game.turn, self.marked(ana), Bingo().winners(self.game)), (0, [], []))
        self.assertEqual(self.stored(), (1, 1))

    def test_a_game_that_never_was_cannot_be_replaced(self):
        self.member("Ana")
        self.assert_refused(BingoError.Kind.ALREADY_STARTED, "some key")

    def test_a_game_goes_with_its_session_and_a_card_with_its_user(self):
        ana, ben = self.member("Ana"), self.member("Ben")
        self.start()
        self.roll(ana, *self.shelf)

        db.session.delete(ben)
        db.session.commit()
        self.assertEqual(self.stored(), (1, 1))
        self.assertEqual(Bingo().winners(self.game), [(ana, 1)])
        Sessions().delete(self.session, self.host)
        db.session.commit()

        self.assertEqual(self.stored(), (0, 0))

    def test_a_seated_guest_who_goes_with_the_session_takes_their_card_along(self):
        self.member("Ana", seated=True)
        self.start()

        Sessions().delete(self.session, self.host)
        db.session.commit()

        self.assertEqual((self.stored(), db.session.query(User).count()), ((0, 0), 1))

    @staticmethod
    def stored() -> tuple[int, int]:
        return db.session.query(BingoGame).count(), db.session.query(BingoCard).count()


class BingoApiTest(BingoTest):
    def setUp(self):
        super().setUp()
        self.ana = self.member("Ana")
        self.query = {"session_key": self.session.key}

    def begin(self, user: User, replaces: str | None = None, **body):
        return self.call("POST", "/bingo", user, {**self.query, "replaces": replaces, **body})

    def seen(self, user: User) -> dict:
        response = self.call("GET", "/bingo", user, query=self.query)
        self.assertEqual(response.status_code, 200)
        return response.json["game"]

    def test_a_game_is_seen_by_everybody_with_their_own_card(self):
        self.assertIsNone(self.seen(self.ana))
        started = self.begin(self.host)
        self.assertEqual((started.status_code, started.json["card"]), (200, None))

        self.roll(self.host, *self.shelf)
        game = self.seen(self.ana)

        self.assertEqual((game["key"], game["turn"], game["players"]), (started.json["key"], 1, 2))
        self.assertEqual([(won["user"]["name"], won["turn"]) for won in game["winners"]], [("Ana", 1), ("Host", 1)])
        self.assertEqual(game["card"]["cells"][CENTRE], {"label": None, "marked": True, "ran_out": False})
        self.assertEqual(
            (len(game["card"]["cells"]), len(game["card"]["lines"]), game["card"]["won_turn"]), (25, 12, 1)
        )

    def test_a_game_has_the_size_asked_for_and_five_by_five_from_a_page_that_asks_for_none(self):
        for n in range(30, 48):
            self.make_ingredient(self.session, f"i{n}")
        key = self.begin(self.host).json["key"]
        self.assertEqual((self.seen(self.ana)["size"], self.seen(self.ana)["card"]["size"]), (5, 5))

        for size in SIZES[1:]:
            key = self.begin(self.host, key, size=size).json["key"]
            game = self.seen(self.ana)
            (printed,) = self.call("GET", "/bingo/cards", self.host, query=self.query).json
            self.assertEqual((game["size"], game["card"]["size"], printed["card"]["size"]), (size, size, size))
            self.assertEqual(len(game["card"]["cells"]), size * size)

        for other in (4, 8, None):
            self.assertEqual(self.begin(self.host, key, size=other).status_code, 400)

    def test_a_card_says_nothing_of_a_diet(self):
        self.member("Ben", nuts=False, meat=False, vegetarian=False)
        self.begin(self.host)

        answers = [self.call("GET", path, self.host, query=self.query) for path in ("/bingo", "/bingo/cards")]

        cells = [cell for card in answers[1].json for cell in card["card"]["cells"]]
        self.assertEqual({frozenset(cell) for cell in cells}, {frozenset({"label", "marked", "ran_out"})})
        for answer in answers:
            for word in ("allergen", "tolerat", "vegan", "unchecked", "nuts"):
                self.assertNotIn(word, answer.get_data(as_text=True))

    def test_only_whoever_manages_the_session_starts_a_game_and_sees_all_cards(self):
        self.assertEqual(self.begin(self.ana).status_code, 403)
        self.assertEqual(self.call("GET", "/bingo/cards", self.host, query=self.query).json, [])
        self.begin(self.host)

        self.assertEqual(self.call("GET", "/bingo/cards", self.ana, query=self.query).status_code, 403)
        cards = self.call("GET", "/bingo/cards", self.host, query=self.query).json
        self.assertEqual([card["user"]["name"] for card in cards], ["Ana"])

    def test_two_who_start_at_once_get_one_game(self):
        first = self.begin(self.host).json["key"]

        again = self.begin(self.host)

        self.assertEqual(
            (again.status_code, again.json["errors"][0]["code"]), (409, "api_error_code.bingo_already_started")
        )
        self.assertEqual(self.seen(self.ana)["key"], first)
        self.assertNotEqual(self.begin(self.host, replaces=first).json["key"], first)

    def test_too_few_ingredients_have_a_code_of_their_own(self):
        for ingredient in self.shelf[10:]:
            ingredient.available = False
        db.session.commit()

        refused = self.begin(self.host)

        self.assertEqual(
            (refused.status_code, refused.json["errors"][0]["code"]), (409, "api_error_code.bingo_too_few_labels")
        )

    def test_whoever_has_no_card_asks_for_one(self):
        def ask():
            return self.call("POST", "/bingo/card", self.host, self.query)

        self.assertEqual(ask().status_code, 404)
        self.begin(self.host)
        self.assertIsNone(self.seen(self.host)["card"])

        card = ask().json["card"]

        self.assertEqual((ask().json["card"], self.seen(self.host)["players"]), (card, 2))

    def test_a_closed_session_shows_its_game_and_takes_no_change(self):
        key = self.begin(self.host).json["key"]
        self.call("POST", "/sessions/close", self.host, {"key": self.session.key})

        self.assertEqual(self.seen(self.ana)["key"], key)
        for refused in (self.begin(self.host, key), self.call("POST", "/bingo/card", self.host, self.query)):
            self.assertEqual(
                (refused.status_code, refused.json["errors"][0]["code"]), (409, "api_error_code.session_closed")
            )

    def test_the_roller_hears_of_a_win_and_everybody_through_the_events(self):
        self.begin(self.host)
        for card in self.game.cards:
            # Any pan completes the lines.
            card.dealt_turn = -1
        db.session.commit()

        rolled = self.call("POST", "/pans/generate", self.host, {"num_fill": 1, "num_sauce": 0}, self.query).json
        told = [
            event
            for event in self.call("GET", "/events", self.ana, query=self.query).json
            if event["event_type"] == "bingo"
        ]

        self.assertEqual([event for event in rolled["events"] if event["event_type"] == "bingo"], told)
        winners = [{"user_id": self.ana.id, "user_name": "Ana"}]
        self.assertEqual(told[0]["data"], {"winners": winners, "pans": 1, "game": self.game.key})
        self.assertIsNotNone(told[0]["ends_at"])

    def test_a_win_is_no_news_any_more_once_its_game_is_replaced_but_the_feed_keeps_it(self):
        def told(path: str) -> list[int]:
            answer = self.call("GET", path, self.ana, query=self.query).json
            events = answer["events"] if path == "/stats" else answer
            return [event["data"]["pans"] for event in events if event["event_type"] == "bingo"]

        key = self.begin(self.host).json["key"]
        self.roll(self.host, *self.shelf)
        self.assertEqual((told("/events"), told("/stats")), ([1], [1]))

        self.begin(self.host, replaces=key)
        self.assertEqual((told("/events"), told("/stats")), ([], [1]))

        self.roll(self.host, *self.shelf[:1])
        self.roll(self.host, *self.shelf)
        self.assertEqual((told("/events"), told("/stats")), ([2], [2, 1]))


class RoundTest(BingoTest):
    OPTIONS = RollOptions(num_fill=4, num_sauce=0)

    def round(self, users: Collection[User], seed: int = 1):
        round_ = Rounds(random.Random(seed)).roll(
            self.host, self.session, f"round {seed}", [user.id for user in users], self.OPTIONS
        )
        db.session.commit()
        return round_

    def test_every_pan_of_a_round_is_a_turn_of_its_own(self):
        users = [self.member(name) for name in ("Ana", "Ben", "Cleo")]
        self.start()

        round_ = self.round(users)

        self.assertEqual(self.game.turn, 3)
        drawn = {ingredient.name for outcome in round_.outcomes for ingredient in outcome.pan.ingredients}
        for user in users:
            labels = {cell.label for cell in self.card(user).cells}
            self.assertEqual(self.marked(user), sorted(drawn & labels))

    def test_a_round_ends_as_the_same_rolls_one_by_one(self):
        """The achievements keep what they loaded across a round, so a win has to get into it."""
        names = "abcdefgh"
        users = [self.member(name) for name in names]

        def played(one_transaction: bool):
            rng = random.Random(3)
            Bingo(rng).start(self.session, None)
            pan_roll = PanRoll(rng, events=Events(()), achievements=Achievements(one_transaction=one_transaction))
            outcomes = [
                pan_roll.roll(user, self.session.key, RollOptions(num_fill=5, num_sauce=0))
                for _ in range(3)
                for user in users
            ]
            told = [
                (
                    sorted(a.key or "" for a in outcome.achievements),
                    [(event.data or {})["winners"] for event in outcome.events],
                )
                for outcome in outcomes
            ]
            db.session.expire_all()
            held = {user.name: sorted(a.key or "" for a in user.achievements) for user in users}
            winners = [(user.name, turn) for user, turn in Bingo().winners(self.game)]
            db.session.rollback()
            return told, held, winners

        apart = played(one_transaction=False)
        self.assertGreater(len(apart[2]), 1, "or the test proves nothing")
        self.assertEqual({name for name, keys in apart[1].items() if "bingo" in keys}, {name for name, _ in apart[2]})
        self.assertEqual(played(one_transaction=True), apart)

    def test_somebody_who_only_took_a_card_wins_it_in_the_middle_of_a_round(self):
        """No member, so no pan of the round has loaded what they are judged by when they win."""
        users = [self.member(name) for name in ("Ana", "Ben")]
        self.start()
        gil = self.make_user("Gil")
        Bingo(random.Random(1)).take(self.session, gil)
        db.session.commit()
        first, *others = self.in_line(gil, LINES[0])

        with mock.patch.object(PanRoll, "_choose_ingredients", side_effect=[[first], others]):
            self.round(users)

        self.assertIn((gil, 2), Bingo().winners(self.game))
        self.assertIn("bingo", {achievement.key for achievement in gil.achievements})
