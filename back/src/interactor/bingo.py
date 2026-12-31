"""Bingo: a game beside the rolls. Everybody has a card of ingredient names, and every pan rolled marks its own on all.

    # Deals every member a card; BingoError, ClosedSessionError.
    game = Bingo(rng).start(session, replaces=None, size=5)
    Bingo().take(session, user)                       # a card for whoever has none
    won = Bingo(rng, events).count(session, user, pan)   # after the pan is stored; None if nobody wins with it
    session.bingo_game                                # the running game, or None
    Bingo().card(game, user), Bingo().cards(game)     # what is on them: Card
    Bingo().winners(game)                             # in the order they won

A label is an ingredient name that somebody at the table can draw at the start: what ``Drawable`` offers and the
``Diet`` of at least one member allows, also if they leave it out, since a missing label would tell of that (ADR 0027).
The labels are frozen with the game, with the ids of their ingredients and the name shown.

A game is played on cards of 5, 6 or 7 cells a side (``BingoSize``), and everything else follows from that
(ADR 0035): an odd size has a free centre (``centre``), the other cells take labels drawn at random
(``labels_on_a_card``), and a line is a whole row, column or diagonal (``lines``).

Marks belong to the game, not to a card (ADR 0025). Every rolled pan is a turn, a hand-picked one is none. The game
keeps for each label the last turn that marked it, and a card the turn it was dealt at: marked on it is what was marked
after that. So a card can't start with marks, and nothing compares clocks or ids of pans. A pan marks a label by an
ingredient the label was frozen with, as long as that still has the name.

A card wins with its first full line, together with every other that gets there by the same pan, and the game goes on.
Marks and wins stay, whatever becomes of the pan, the ingredient or the diet. ``Cell.ran_out`` says that no roll can
bring a label any more: it asks only the shelf, never a diet, or a card would tell of one.
Whoever has no card when they roll gets one first. Nothing deals a card while reading (ADR 0012).

A session has one game: a new one replaces it and has to name the one it replaces, so two people can't start two at
once. A win is announced as the event ``bingo``, which can't be switched off and is no surprise (ADR 0024). Once its
game is replaced, only the feed tells of it (``Events.pending``).
Who may start is ``Permissions.run_bingo``; nothing here checks. Changes are flushed; the endpoint commits the
request's transaction (ADR 0008).
"""

import random
from collections.abc import Collection, Iterable, Sequence
from dataclasses import dataclass
from enum import Enum
from functools import cache

from back.src.driver.database import db
from back.src.entity.bingo_card import BingoCard
from back.src.entity.bingo_game import BingoGame, BingoSize, StoredLabel
from back.src.entity.event import Event
from back.src.entity.ingredient import Ingredient, IngredientType
from back.src.entity.pan import Pan
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.diet import Diet
from back.src.interactor.drawable import Drawable
from back.src.interactor.event_data import BingoData, BingoWinner
from back.src.interactor.events import Events
from back.src.interactor.ingredient_names import same_name
from back.src.interactor.sessions import refuse_if_closed
from back.src.repository.user_repository import UserRepository

# Not one of ``EventType``: whoever wins is told so, whatever is switched off.
EVENT_TYPE = "bingo"


def centre(size: int) -> int | None:
    """The free cell; None for an even size, whose middle is no cell."""
    return size * size // 2 if size % 2 else None


def labels_on_a_card(size: int) -> int:
    """Also the fewest a game needs."""
    return size * size - size % 2


@cache
def lines(size: int) -> tuple[tuple[int, ...], ...]:
    """Each as indexes into the cells."""
    cells = size * size
    return (
        *(tuple(range(row * size, (row + 1) * size)) for row in range(size)),
        *(tuple(range(column, cells, size)) for column in range(size)),
        tuple(range(0, cells, size + 1)),
        tuple(range(size - 1, cells - 1, size - 1)),
    )


class BingoError(Exception):
    """Nothing started or dealt. ``kind`` says why."""

    class Kind(Enum):
        TOO_FEW_LABELS = "too_few_labels"
        # The game to replace isn't the running one, since somebody else has just started another.
        ALREADY_STARTED = "already_started"
        NO_GAME = "no_game"

    def __init__(self, kind: Kind, detail: str):
        super().__init__(detail)
        self.kind = kind


@dataclass(frozen=True)
class Cell:
    # None: the free centre.
    label: str | None
    marked: bool
    ran_out: bool


@dataclass(frozen=True)
class Card:
    user: User
    size: BingoSize
    # Row by row.
    cells: list[Cell]
    # The full ones, as indexes into the cells.
    lines: list[tuple[int, ...]]
    won_turn: int | None


@dataclass(frozen=True)
class Won:
    """What one pan decided."""

    winners: list[User]
    event: Event


class Bingo:
    def __init__(self, rng: random.Random | None = None, events: Events | None = None) -> None:
        self._rng = rng or random.Random()
        self._events = events or Events()
        self._users = UserRepository()

    def start(self, session: RaclottoSession, replaces: str | None, size: BingoSize = 5) -> BingoGame:
        """``replaces`` is the key of the game that is over with this, None if there is none."""
        refuse_if_closed(session)
        running = session.bingo_game
        if (running.key if running is not None else None) != replaces:
            raise BingoError(BingoError.Kind.ALREADY_STARTED, "Another game has started meanwhile")
        members = self._users.eaters(self._users.get_users_in_session(session.id))
        labels = _labels(session, {Diet.of(member).whatever_the_taste() for member in members.values()})
        if len(labels) < (needed := labels_on_a_card(size)):
            raise BingoError(
                BingoError.Kind.TOO_FEW_LABELS,
                f"A game of {size} by {size} needs {needed} ingredients that somebody can draw",
            )
        if running is not None:
            db.session.delete(running)
            db.session.flush()
            db.session.expire(session, ["bingo_game"])
        game = BingoGame(size=size, turn=0, labels=labels, marked=[0] * len(labels))
        session.bingo_game = game
        for _, member in sorted(members.items()):
            self._deal(game, member)
        db.session.flush()
        return game

    def take(self, session: RaclottoSession, user: User) -> BingoGame:
        """Deal ``user`` a card of the running game, unless they have one; they needn't be a member yet."""
        refuse_if_closed(session)
        game = session.bingo_game
        if game is None:
            raise BingoError(BingoError.Kind.NO_GAME, "No bingo game is running in this session")
        self._deal_if_missing(game, user)
        db.session.flush()
        return game

    def count(self, session: RaclottoSession, user: User, pan: Pan) -> Won | None:
        """Mark what ``user`` has just rolled on every card, theirs dealt now if they have none; who wins with it."""
        game = session.bingo_game
        if game is None or pan.hand_picked:
            return None
        self._deal_if_missing(game, user)
        game.turn += 1
        rolled = {ingredient.id: same_name(ingredient.name) for ingredient in pan.ingredients}
        # Replaced, not changed: the column doesn't notice what happens inside its list.
        game.marked = [
            game.turn if any(rolled.get(id) == label["key"] for id in label["ingredient_ids"]) else before
            for label, before in zip(game.labels, game.marked, strict=True)
        ]
        won = [card for card in game.cards if card.won_turn is None and _full_lines(game, _marks(game, card))]
        for card in won:
            card.won_turn = game.turn
        db.session.flush()
        if not won:
            return None
        winners = self._by_name(card.user_id for card in won)
        return Won(winners, self._announce(session, winners, game))

    def card(self, game: BingoGame, user: User) -> Card | None:
        card = next((card for card in game.cards if card.user_id == user.id), None)
        if card is None:
            return None
        return self._read(game, card, user, _on_the_shelf(game, card.labels))

    def cards(self, game: BingoGame) -> list[Card]:
        """Everybody's, by name."""
        cards = {card.user_id: card for card in game.cards}
        on_the_shelf = _on_the_shelf(game, range(len(game.labels)))
        return [self._read(game, cards[user.id], user, on_the_shelf) for user in self._by_name(cards)]

    def winners(self, game: BingoGame) -> list[tuple[User, int]]:
        """Each with the turn they won at, the first ones first."""
        turns = {card.user_id: card.won_turn for card in game.cards if card.won_turn is not None}
        return sorted(((user, turns[user.id]) for user in self._by_name(turns)), key=lambda won: won[1])

    def _deal_if_missing(self, game: BingoGame, user: User) -> None:
        if all(card.user_id != user.id for card in game.cards):
            self._deal(game, user)

    def _deal(self, game: BingoGame, user: User) -> None:
        labels = self._rng.sample(range(len(game.labels)), labels_on_a_card(game.size))
        game.cards.append(BingoCard(user_id=user.id, labels=labels, dealt_turn=game.turn))

    def _by_name(self, user_ids: Iterable[int]) -> list[User]:
        return sorted(self._users.by_ids(user_ids).values(), key=lambda user: (user.name.casefold(), user.id))

    def _announce(self, session: RaclottoSession, winners: Sequence[User], game: BingoGame) -> Event:
        names = " and ".join(user.name for user in winners)
        return self._events.announce(
            session,
            EVENT_TYPE,
            f"Bingo for {names} with pan {game.turn} of the game.",
            BingoData(
                winners=[BingoWinner(user_id=user.id, user_name=user.name) for user in winners],
                pans=game.turn,
                game=game.key,
            ),
        )

    @staticmethod
    def _read(game: BingoGame, card: BingoCard, user: User, on_the_shelf: Collection[int]) -> Card:
        marks = _marks(game, card)
        cells = [
            Cell(label=None, marked=marked, ran_out=False)
            if label is None
            else Cell(label=game.labels[label]["name"], marked=marked, ran_out=label not in on_the_shelf)
            for label, marked in zip(_placed(game, card), marks, strict=True)
        ]
        return Card(user=user, size=game.size, cells=cells, lines=_full_lines(game, marks), won_turn=card.won_turn)


def _labels(session: RaclottoSession, diets: Collection[Diet]) -> list[StoredLabel]:
    """One for each name on the shelf that one of the diets allows, whatever it is: a fill, a sauce or both."""
    pool = Drawable(session)
    by_name: dict[str, list[Ingredient]] = {}
    for ingredient_type in (IngredientType.FILL, IngredientType.SAUCE):
        for ingredient in pool.of_type(ingredient_type):
            if key := same_name(ingredient.name):
                by_name.setdefault(key, []).append(ingredient)
    return [
        StoredLabel(name=str(same[0].name).strip(), key=key, ingredient_ids=[ingredient.id for ingredient in same])
        for key, same in by_name.items()
        if any(diet.allows(ingredient) for diet in diets for ingredient in same)
    ]


def _on_the_shelf(game: BingoGame, labels: Iterable[int]) -> set[int]:
    """Those of the labels a roll can still bring to somebody, whoever that is."""
    asked = {label: game.labels[label] for label in labels}
    ids = {id for label in asked.values() for id in label["ingredient_ids"]}
    names = {ingredient.id: same_name(ingredient.name) for ingredient in Drawable(game.session).by_ids(ids)}
    return {
        index for index, label in asked.items() if any(names.get(id) == label["key"] for id in label["ingredient_ids"])
    }


def _placed(game: BingoGame, card: BingoCard) -> list[int | None]:
    """The label of every cell, row by row; None in the free centre."""
    free = centre(game.size)
    return [*card.labels] if free is None else [*card.labels[:free], None, *card.labels[free:]]


def _marks(game: BingoGame, card: BingoCard) -> list[bool]:
    return [label is None or game.marked[label] > card.dealt_turn for label in _placed(game, card)]


def _full_lines(game: BingoGame, marks: Sequence[bool]) -> list[tuple[int, ...]]:
    return [line for line in lines(game.size) if all(marks[cell] for cell in line)]
