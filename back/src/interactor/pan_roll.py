"""Pan roll: a user rolls a pan in a session and gets back everything that happened.

    outcome = PanRoll().roll(user, session_key, RollOptions(total_columns=4))
    outcome.pan, outcome.reward, outcome.achievements, outcome.events

Behind ``roll``: diet eligibility, the fill/sauce split, sampling, naming,
the ingredient of the hour, preparation type and cheese rolls, session
membership, achievements, events, XP and level. Sampling makes what the
user got in their last pans in the session less likely (``RECENT_WEIGHTS``),
and a generated name (``pan_names``), in the roller's language, keeps its
adjective unique within the session while the word list lasts. A rolled
pan claims the golden pan that waits for its roller (``GoldenPan``), and
gets no cheese during a strike (``CheeseStrike``). It counts in the
session's bingo game (``Bingo``), whose winners ``events`` names. A closed
session refuses the roll before anything is written (``RollError.Kind.SESSION_CLOSED``).
Asked for again by its id, a roll whose answer got lost answers with the
same pan and rolls nothing (ADR 0021).
``roll`` flushes but never commits: the request's transaction holds all of
it, so a failure anywhere, building the response included, leaves nothing
behind. Randomness, the events' included, comes from an injectable
``random.Random`` so tests can seed it.
"""

import random
from collections.abc import Callable, Collection, Sequence
from dataclasses import dataclass, field
from enum import Enum

from back.src.driver.database import db
from back.src.entity.achievement import Achievement
from back.src.entity.event import Event
from back.src.entity.ingredient import Ingredient, IngredientType
from back.src.entity.pan import Pan
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.achievements import Achievements, BingoWon, PanRolled
from back.src.interactor.bingo import Bingo
from back.src.interactor.cheese_strike import EVENT_TYPE as CHEESE_STRIKE
from back.src.interactor.cheese_strike import CheeseStrike
from back.src.interactor.diet import Diet
from back.src.interactor.drawable import Drawable
from back.src.interactor.events import Events
from back.src.interactor.golden_pan import EVENT_TYPE as GOLDEN_PAN
from back.src.interactor.golden_pan import GoldenPan
from back.src.interactor.ingredient_of_the_hour import IngredientOfTheHour, Pick
from back.src.interactor.levels import Levels, Reward
from back.src.interactor.pan_names import unique_pan_name
from back.src.interactor.sessions import ClosedSessionError, Sessions, refuse_if_closed
from back.src.repository.pan_repository import PanRepository
from back.src.repository.preparation_type_repository import PreparationTypeRepository
from back.src.repository.session_repository import SessionRepository


@dataclass(frozen=True)
class RollOptions:
    """What the user asked for. Give exactly one of:

    * ``num_fill`` / ``num_sauce``: classic roll with fixed counts
    * ``total_columns``: bandit roll, the fill/sauce split is random
    * ``ingredient_ids``: a hand-picked pan, every one drawable; of the diet only the allergens
      apply, not even what the user leaves out, and it earns no XP
    """

    num_fill: int | None = None
    num_sauce: int | None = None
    total_columns: int | None = None
    ingredient_ids: Sequence[int] | None = None
    name: str | None = None
    preparation_type_id: int | None = None
    roll_preparation_type: bool = False
    roll_cheese: bool = False


@dataclass(frozen=True)
class RefusedIngredients:
    """Names of what the roller's allergens keep out of a hand-picked pan, and why."""

    not_tolerated: list[str]
    # Someone has to check them first; they may turn out fine.
    unchecked: list[str]


class RollError(Exception):
    """The roll could not happen. ``kind`` says why."""

    class Kind(Enum):
        SESSION_NOT_FOUND = "session_not_found"
        SESSION_CLOSED = "session_closed"
        PREPARATION_TYPE_NOT_FOUND = "preparation_type_not_found"
        PREPARATION_TYPE_NOT_IN_SESSION = "preparation_type_not_in_session"
        NO_INGREDIENTS = "no_ingredients"
        NOTHING_CHECKED = "nothing_checked"
        # Only what the roller leaves out would suit them.
        ALL_LEFT_OUT = "all_left_out"
        INGREDIENT_NOT_DRAWABLE = "ingredient_not_drawable"
        NOT_TOLERATED = "not_tolerated"
        INVALID_OPTIONS = "invalid_options"

    def __init__(self, kind: Kind, detail: str, refused: RefusedIngredients | None = None, unchecked: int = 0):
        super().__init__(detail)
        self.kind = kind
        self.detail = detail
        self.refused = refused
        # With NOTHING_CHECKED: how many ingredients only lack the check.
        self.unchecked = unchecked


@dataclass
class RollOutcome:
    pan: Pan
    reward: Reward
    achievements: list[Achievement] = field(default_factory=list)
    events: list[Event] = field(default_factory=list)


# How likely a column of a bandit pan is a sauce, beyond the one it always has.
SAUCE_SHARE = 0.25


def split_columns(total: int, fills_available: int, sauces_available: int, rng: random.Random) -> tuple[int, int]:
    """Randomly split ``total`` columns into (fills, sauces).

    Never exceeds what is available, never exceeds ``total``, and gives at
    least one of each type when both exist and there are two or more columns.
    Most are fills: sauces outnumber them only if there are too few.
    """
    total = min(total, fills_available + sauces_available)
    if total <= 0:
        return 0, 0
    if fills_available == 0:
        return 0, total
    if sauces_available == 0:
        return total, 0
    if total == 1:
        return 1, 0

    sauces = min(1 + sum(rng.random() < SAUCE_SHARE for _ in range(total - 2)), total // 2)
    fills = total - sauces
    if fills > fills_available:
        fills, sauces = fills_available, total - fills_available
    if sauces > sauces_available:
        fills, sauces = total - sauces_available, sauces_available
    return fills, sauces


# The weight of an ingredient that was in the user's newest pan in the session, and in the one before.
RECENT_WEIGHTS = (0.2, 0.5)


def weighted_sample[T](population: Sequence[T], k: int, weight: Callable[[T], float], rng: random.Random) -> list[T]:
    """``k`` distinct items, each drawn with a chance proportional to its weight (Efraimidis-Spirakis)."""
    keyed = sorted(population, key=lambda item: rng.random() ** (1 / weight(item)), reverse=True)
    return keyed[:k]


class PanRoll:
    def __init__(
        self,
        rng: random.Random | None = None,
        name_pan: Callable[[Collection[str], str], str] | None = None,
        achievements: Achievements | None = None,
        events: Events | None = None,
        cheese_strike: CheeseStrike | None = None,
    ):
        self._rng = rng or random.Random()
        self._name_pan = name_pan or (lambda taken, language: unique_pan_name(taken, language, self._rng))
        self._achievements = achievements or Achievements()
        self._events = events or Events(rng=self._rng)
        self._bingo = Bingo(self._rng, self._events)
        self._sessions = SessionRepository()
        self._pans = PanRepository()
        self._ingredient_of_the_hour = IngredientOfTheHour()
        self._golden_pan = GoldenPan()
        self._cheese_strike = cheese_strike or CheeseStrike()
        self._prep_types = PreparationTypeRepository()
        self._levels = Levels()
        self._membership = Sessions(achievements=self._achievements)

    def roll(self, user: User, session_key: str, options: RollOptions, roll_id: str | None = None) -> RollOutcome:
        """``roll_id`` is made up by whoever asks and names the roll when they ask again."""
        session = self._sessions.by_key(session_key)
        if not session:
            raise RollError(RollError.Kind.SESSION_NOT_FOUND, "The specified session does not exist")
        earlier = self._pans.by_roll_id(user.id, roll_id) if roll_id is not None else None
        if earlier is not None:
            return RollOutcome(pan=earlier, reward=self._levels.awarded(user, earlier))
        try:
            refuse_if_closed(session)
        except ClosedSessionError as e:
            raise RollError(RollError.Kind.SESSION_CLOSED, str(e)) from e

        pick = self._ingredient_of_the_hour.current(session)
        ingredients = self._choose_ingredients(user, session, options, pick)
        hand_picked = options.ingredient_ids is not None
        with_pick = pick is not None and not hand_picked and pick.ingredient in ingredients
        prep_type_id, rolled_prep_type = self._preparation_type(session, options)
        cheese_on_strike = options.roll_cheese and self._cheese_on_strike(session)
        roll_cheese = options.roll_cheese and not cheese_on_strike
        cheese_level = self._rng.randint(0, 9) if roll_cheese else None
        golden = not hand_picked and self._events.enabled(session, GOLDEN_PAN) and self._golden_pan.claim(session, user)

        self._membership.join(user, session)
        pan = Pan(
            name=options.name or self._name_pan(self._pans.names_in_session(session.id), user.language),
            ingredients=ingredients,
            ingredient_of_the_hour=with_pick,
            hand_picked=hand_picked,
            user_id=user.id,
            session_id=session.id,
            preparation_type_id=prep_type_id,
            cheese_level=cheese_level,
            rolled_preparation_type=rolled_prep_type,
            rolled_cheese=roll_cheese,
            cheese_on_strike=cheese_on_strike,
            golden=golden,
            roll_id=roll_id,
        )
        db.session.add(pan)
        db.session.flush()

        reward = self._levels.award(user, pan)
        if reward.leveled_up:
            pan.reached_level = reward.level
            db.session.flush()

        rolled = PanRolled(pan=pan, user=user, session=session)
        events = self._events.record(rolled)
        bingo = self._bingo.count(session, user, pan)
        wins = [BingoWon(winner=winner, session=session) for winner in bingo.winners] if bingo is not None else []
        changes = self._achievements.record(rolled, wins)

        return RollOutcome(
            pan=pan,
            reward=reward,
            achievements=changes.unlocked_for(user.id),
            events=[*events, bingo.event] if bingo is not None else events,
        )

    def _cheese_on_strike(self, session: RaclottoSession) -> bool:
        return self._cheese_strike.on(session) and self._events.enabled(session, CHEESE_STRIKE)

    def _choose_ingredients(
        self, user: User, session: RaclottoSession, options: RollOptions, pick: Pick | None
    ) -> list[Ingredient]:
        if options.ingredient_ids is not None:
            return self._picked(session, options.ingredient_ids, Diet.of(user))

        diet = Diet.of(user)
        pool = Drawable(session)
        fills = pool.of_type(IngredientType.FILL, diet)
        sauces = pool.of_type(IngredientType.SAUCE, diet)

        if options.total_columns is not None:
            if options.total_columns < 1:
                raise RollError(RollError.Kind.INVALID_OPTIONS, "total_columns must be at least 1")
            if not fills and not sauces:
                self._refuse_if_they_can_help_it(pool, diet, set(IngredientType))
                raise RollError(
                    RollError.Kind.NO_INGREDIENTS,
                    "No available ingredients found for this session",
                )
            num_fill, num_sauce = split_columns(options.total_columns, len(fills), len(sauces), self._rng)
        else:
            asked_fill = max(options.num_fill if options.num_fill is not None else 3, 0)
            asked_sauce = max(options.num_sauce if options.num_sauce is not None else 2, 0)
            num_fill, num_sauce = min(asked_fill, len(fills)), min(asked_sauce, len(sauces))
            if num_fill == 0 and num_sauce == 0:
                asked = {IngredientType.FILL: asked_fill, IngredientType.SAUCE: asked_sauce}
                self._refuse_if_they_can_help_it(pool, diet, {kind for kind, count in asked.items() if count > 0})

        if num_fill == 0 and num_sauce == 0:
            raise RollError(
                RollError.Kind.NO_INGREDIENTS,
                "At least one fill or sauce ingredient must be selected",
            )

        weight = self._recency_weight(user, session)
        chosen_fills = weighted_sample(fills, num_fill, weight, self._rng)
        chosen_sauces = weighted_sample(sauces, num_sauce, weight, self._rng)
        wanted = pick.ingredient if pick is not None and user.add_ingredient_of_the_hour else None
        if wanted is not None and wanted in fills and wanted not in chosen_fills:
            # It takes a fill's place, so a bandit pan keeps its column count.
            if chosen_fills:
                chosen_fills[self._rng.randrange(len(chosen_fills))] = wanted
            else:
                chosen_fills.append(wanted)
        return chosen_fills + chosen_sauces

    def _recency_weight(self, user: User, session: RaclottoSession) -> Callable[[Ingredient], float]:
        weights: dict[int, float] = {}
        recent = self._pans.latest_of_user(session.id, user.id, limit=len(RECENT_WEIGHTS))
        for pan, pan_weight in reversed(list(zip(recent, RECENT_WEIGHTS, strict=False))):
            for ingredient in pan.ingredients:
                weights[ingredient.id] = pan_weight
        return lambda ingredient: weights.get(ingredient.id, 1.0)

    @staticmethod
    def _refuse_if_they_can_help_it(pool: Drawable, diet: Diet, asked: Collection[IngredientType]) -> None:
        """With nothing to draw for ``diet``, say so if checking what was asked for or leaving out less would help."""
        unchecked = sum(counts.unchecked for kind, counts in pool.counts(diet).items() if kind in asked)
        if unchecked > 0:
            raise RollError(
                RollError.Kind.NOTHING_CHECKED,
                f"{unchecked} ingredients still have to be checked for allergens",
                unchecked=unchecked,
            )
        if diet.left_out:
            with_all = pool.counts(diet.whatever_the_taste())
            if any(counts.allowed or counts.unchecked for kind, counts in with_all.items() if kind in asked):
                raise RollError(RollError.Kind.ALL_LEFT_OUT, "The roller leaves out everything that would suit them")

    @staticmethod
    def _picked(session: RaclottoSession, ids: Sequence[int], diet: Diet) -> list[Ingredient]:
        if not ids:
            raise RollError(RollError.Kind.INVALID_OPTIONS, "ingredients must be a non-empty list")
        wanted = set(ids)
        found = Drawable(session).by_ids(wanted)
        if len(found) < len(wanted):
            missing = sorted(wanted - {ingredient.id for ingredient in found})
            raise RollError(
                RollError.Kind.INGREDIENT_NOT_DRAWABLE,
                f"Not drawable in this session: ingredients {', '.join(map(str, missing))}",
            )
        refused = [ingredient for ingredient in found if not diet.tolerates(ingredient)]
        if refused:
            why = RefusedIngredients(
                not_tolerated=[str(i.name) for i in refused if diet.contains_avoided(i)],
                unchecked=[str(i.name) for i in refused if not diet.contains_avoided(i)],
            )
            raise RollError(
                RollError.Kind.NOT_TOLERATED,
                f"Not tolerated: {', '.join(why.not_tolerated) or 'none'}; "
                f"not checked for allergens: {', '.join(why.unchecked) or 'none'}",
                refused=why,
            )
        return found

    def _preparation_type(self, session: RaclottoSession, options: RollOptions) -> tuple[int | None, bool]:
        if options.roll_preparation_type:
            available = self._prep_types.by_session(session.id)
            if available:
                return self._rng.choice(available).id, True
            return None, False
        if options.preparation_type_id:
            prep_type = self._prep_types.by_id(options.preparation_type_id)
            if not prep_type:
                raise RollError(
                    RollError.Kind.PREPARATION_TYPE_NOT_FOUND,
                    "The specified preparation type does not exist",
                )
            if prep_type.session_id is not None and prep_type.session_id != session.id:
                raise RollError(
                    RollError.Kind.PREPARATION_TYPE_NOT_IN_SESSION,
                    "The specified preparation type is not available for this session",
                )
            return prep_type.id, False
        return None, False
