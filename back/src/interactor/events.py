"""Session events: tell the module what happened, get back the events it announced.

    events = Events().record(PanRolled(pan, user, session))
    config = Events().configure("pan_swap", enabled=True, frequency_minutes=30, session=session)
    config = Events().configure("twin_pan", enabled=False, frequency_minutes=None, party=party)
    Events().change_config(config, {"frequency_minutes": None})
    Events().enabled(session, "golden_pan")
    Events().announce(session, "round", message, data)
    Events().announce(session, "allergen_added", message, data, only_for=user)

Which evaluators react to which fact, whether an event type is enabled for the session, when it may fire and
storing what fired all live behind ``record``. A session's own config overrides the global one; for the event types
a party shares (``SHARED_EVENT_TYPES``), the party's own overrides both. A shared event announces itself in other
sessions of the party too, each that is active and has the type enabled; ``record`` returns only the fact's session's.

``record`` also sets the evening's rhythm (ADR 0024). A type keeps its own pause: its cooldown, or its config's
frequency. After any surprise the table gets ``PAUSE``. From then on each roll draws whether it has been quiet for long
enough, which is certain after twice that, and the lot names the one type that may come with it; the last one again only
if no other can. A type that doesn't wait for that says so (``EventEvaluator.waits``).

Two types outlast their announcement (``LASTING_EVENT_TYPES``), ``GoldenPan`` and ``CheeseStrike``: switching one off
ends its effect and takes it out of ``pending``. ``announce`` stores an event another module decided on: no evaluator,
config or pause has a say in it, and it is no surprise to pause after. Both flush; the endpoint commits the request's
transaction (ADR 0008).
"""

import logging
import random
from collections.abc import Callable, Mapping, Sequence
from datetime import UTC, datetime, timedelta
from typing import Any

from back.src.driver.clock import as_utc
from back.src.driver.database import db
from back.src.entity.event import Event
from back.src.entity.event_config import EventConfig
from back.src.entity.party import Party
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.cheese_strike import DURATION as STRIKE_LASTS
from back.src.interactor.cheese_strike import CheeseStrike
from back.src.interactor.event_data import BingoData, EventData, read
from back.src.interactor.event_evaluator import EventEvaluator, Triggered
from back.src.interactor.event_evaluators.cheese_strike_evaluator import CheeseStrikeEvaluator
from back.src.interactor.event_evaluators.golden_pan_evaluator import GoldenPanEvaluator
from back.src.interactor.event_evaluators.ingredient_of_the_hour_evaluator import IngredientOfTheHourEvaluator
from back.src.interactor.event_evaluators.pan_swap_evaluator import PanSwapEvaluator
from back.src.interactor.event_evaluators.sauce_roulette_evaluator import SauceRouletteEvaluator
from back.src.interactor.event_evaluators.trades import TRADES, WINDOW, standing
from back.src.interactor.event_evaluators.twin_pan_evaluator import TwinPanEvaluator
from back.src.interactor.facts import Fact
from back.src.repository.event_config_repository import EventConfigRepository
from back.src.repository.event_repository import EventRepository

logger = logging.getLogger(__name__)

# What a party has a config of its own for; places apart can share nothing handed across a table.
SHARED_EVENT_TYPES = frozenset({IngredientOfTheHourEvaluator.event_type, TwinPanEvaluator.event_type})
# What later rolls depend on after the announcement.
LASTING_EVENT_TYPES = frozenset({GoldenPanEvaluator.event_type, CheeseStrikeEvaluator.event_type})


# `bingo.py`, which imports this module, announces it.
_BINGO = "bingo"
# `cheers.py`, which does too.
_CHEER = "cheer"

# How long what only tells of something is news: later it would come upon people as if it had just happened.
_NEWS = timedelta(minutes=15)
_LASTS = {
    **dict.fromkeys(TRADES, WINDOW),
    CheeseStrikeEvaluator.event_type: STRIKE_LASTS,
    TwinPanEvaluator.event_type: _NEWS,
    # `rounds.py`, which imports this module, announces it.
    "round": _NEWS,
    _BINGO: _NEWS,
    # A shout across, over as soon as it is heard.
    _CHEER: timedelta(minutes=2),
}
# The newest that ``pending`` tells: with nobody dismissing them, an evening's would come along with every answer.
_CHEERS_TOLD = 10


def ends_at(event: Event) -> datetime | None:
    """When a trade can't be made any more, a strike is over or something is no news; None if no clock ends it.

    Only the browser can go by it, as an unchanged answer isn't sent again (ADR 0013).
    """
    lasts = _LASTS.get(event.event_type)
    # In UTC, or one just before the clock goes back would last an hour longer.
    return event.created_at.astimezone(UTC) + lasts if lasts is not None else None


def _in_running_game(event: Event, session: RaclottoSession) -> bool:
    data, game = read(event, BingoData), session.bingo_game
    return data is not None and game is not None and data["game"] == game.key


class NotSharedError(ValueError):
    """A party config of an event type a party doesn't share."""


def default_evaluators(
    rng: random.Random | None = None, clock: Callable[[], datetime] = datetime.now
) -> tuple[EventEvaluator, ...]:
    return (
        PanSwapEvaluator(),
        IngredientOfTheHourEvaluator(rng),
        TwinPanEvaluator(),
        GoldenPanEvaluator(),
        CheeseStrikeEvaluator(CheeseStrike(clock)),
        SauceRouletteEvaluator(rng),
    )


# A day: longer than any evening.
MAX_FREQUENCY_MINUTES = 24 * 60
# What the table gets to enjoy a surprise before the next one, unless a type's own pause is shorter.
PAUSE = timedelta(minutes=8)


class Events:
    def __init__(
        self,
        evaluators: Sequence[EventEvaluator] | None = None,
        clock: Callable[[], datetime] = datetime.now,
        rng: random.Random | None = None,
    ):
        self._rng = rng or random.Random()
        self._evaluators = tuple(evaluators) if evaluators is not None else default_evaluators(self._rng, clock)
        self._clock = clock
        self._events = EventRepository()
        self._configs = EventConfigRepository()

    def record(self, fact: Fact) -> list[Event]:
        """Ask the enabled evaluators that react to ``fact`` whose time has come; store what fires."""
        cooldowns = self._cooldowns(fact)
        if not cooldowns:
            return []
        now = self._clock()
        quiet = self._quiet(fact.session, now)
        ready = {each: pause for each, pause in cooldowns.items() if quiet.get(each.event_type, pause) >= pause}
        announced: list[Event] = []
        for evaluator in ready:
            if not evaluator.waits(evaluator.event_type in quiet):
                announced += self._ask(evaluator, fact, now)
        if not announced:
            for evaluator in self._drawn(ready, quiet):
                announced = self._ask(evaluator, fact, now)
                if announced:
                    break
        return announced

    def _cooldowns(self, fact: Fact) -> dict[EventEvaluator, timedelta]:
        """Of each enabled evaluator that reacts to the fact."""
        configs = self._effective(fact.session)
        cooldowns = {}
        for evaluator in self._evaluators:
            config = configs.get(evaluator.event_type)
            if isinstance(fact, evaluator.reacts_to) and (config is None or config.enabled):
                cooldowns[evaluator] = self._cooldown(evaluator, config)
        return cooldowns

    def _quiet(self, session: RaclottoSession, now: datetime) -> dict[str, timedelta]:
        """How long ago each type of surprise last came in the session, without those that never did."""
        types = [evaluator.event_type for evaluator in self._evaluators]
        last = self._events.last_of_each(session.id, types)
        # In UTC, or the hour that comes twice in autumn would pass without one.
        return {event_type: as_utc(now) - as_utc(at) for event_type, at in last.items()}

    def _drawn(self, ready: Mapping[EventEvaluator, timedelta], quiet: Mapping[str, timedelta]) -> list[EventEvaluator]:
        """Those that may surprise the table now, the first that can does: the one the lot fell on."""
        waiting = [evaluator for evaluator in ready if evaluator.waits(evaluator.event_type in quiet)]
        last = min(quiet, key=quiet.__getitem__, default=None)
        if last is not None:
            # Likelier the longer it has been quiet, and certain after twice the pause.
            patience = max(1, 2 * self._rng.random())
            waiting = [each for each in waiting if quiet[last] >= min(PAUSE, ready[each]) * patience]
        waiting.sort(key=lambda each: self._rng.expovariate(each.weight))
        if waiting and waiting[0].event_type == last:
            return [*waiting[1:], waiting[0]]
        # No other in its place, or no round would ever turn up a trade: its first pan has nobody to trade with yet.
        return waiting[:1]

    def _ask(self, evaluator: EventEvaluator, fact: Fact, now: datetime) -> list[Event]:
        """Store what the evaluator announces for the fact, in every place; those of the fact's session."""
        try:
            triggered = evaluator.evaluate(fact)
        except Exception:
            # Events are garnish on a roll; a broken evaluator must not fail the roll.
            logger.exception("Event evaluator %s failed", evaluator.event_type)
            return []
        announced: list[Event] = []
        for announcement in self._announcements(triggered):
            target = announcement.session or fact.session
            if target.id != fact.session.id and not self._fires_in(target, evaluator.event_type):
                continue
            event = Event(
                session_id=target.id,
                event_type=evaluator.event_type,
                message=announcement.message,
                data=dict(announcement.data),
                created_at=now,
            )
            db.session.add(event)
            if target.id == fact.session.id:
                announced.append(event)
        db.session.flush()
        return announced

    def announce(
        self,
        session: RaclottoSession,
        event_type: str,
        message: str,
        data: EventData,
        only_for: User | None = None,
    ) -> Event:
        """Store an event that always happens, whatever the configs say; nobody but ``only_for`` ever hears of it."""
        event = Event(
            session_id=session.id,
            event_type=event_type,
            message=message,
            data=dict(data),
            created_at=self._clock(),
            only_for_user_id=only_for.id if only_for is not None else None,
        )
        db.session.add(event)
        db.session.flush()
        return event

    def pending(self, session: RaclottoSession, user: User) -> list[Event]:
        """The session's events ``user`` has not dismissed, newest first.

        None whose effect was switched off, no trade that can't be made any more (``standing``), no win in a bingo
        game that another has replaced, and only the last few cheers.
        """
        pending = self._events.pending(session.id, user.id)
        lasting = {event.event_type for event in pending} & LASTING_EVENT_TYPES
        ended = {event_type for event_type in lasting if not self.enabled(session, event_type)}
        trades = {event.id for event in pending if event.event_type in TRADES}
        over = trades - {event.id for event in standing(event for event in pending if event.id in trades)}
        over |= {event.id for event in pending if event.event_type == _BINGO and not _in_running_game(event, session)}
        over |= {event.id for event in [each for each in pending if each.event_type == _CHEER][_CHEERS_TOLD:]}
        return [event for event in pending if event.event_type not in ended and event.id not in over]

    def enabled(self, session: RaclottoSession, event_type: str) -> bool:
        """Whether the event type is switched on for the session."""
        config = self._effective(session).get(event_type)
        return config is None or config.enabled

    def dismiss(self, event_id: int, user: User) -> bool:
        """Hide an event from ``user``, also if it is hidden already; False when it isn't there for them to see."""
        return self._events.dismiss_for_user(event_id, user.id)

    def cooldowns(self) -> dict[str, timedelta]:
        """Each type's own, which holds until a config sets a frequency."""
        return {evaluator.event_type: evaluator.cooldown for evaluator in self._evaluators}

    def configs(self, session: RaclottoSession | None) -> list[EventConfig]:
        """The session's effective config of each event type that has one; without a session, every config."""
        if session is None:
            return self._configs.visible_to(None)
        return list(self._effective(session).values())

    def party_configs(self, party: Party) -> list[EventConfig]:
        """The party's own configs, oldest first."""
        return sorted(party.event_configs, key=lambda config: config.id)

    def configure(
        self,
        event_type: str,
        enabled: bool,
        frequency_minutes: int | None,
        session: RaclottoSession | None = None,
        party: Party | None = None,
    ) -> EventConfig:
        """Save the session's own config, the party's, or the global one without either.

        A None frequency keeps the stored one. A party has configs only of ``SHARED_EVENT_TYPES``.
        """
        if party is not None:
            if event_type not in SHARED_EVENT_TYPES:
                raise NotSharedError(f"A party shares no {event_type} events")
            return self._configs.save_for_party(event_type, enabled, frequency_minutes, party)
        return self._configs.save(event_type, enabled, frequency_minutes, session.id if session else None)

    def change_config(self, config: EventConfig, changes: Mapping[str, Any]) -> None:
        """Set the given ``enabled`` and ``frequency_minutes``; a None frequency falls back to the event's cooldown."""
        for field in ("enabled", "frequency_minutes"):
            if field in changes:
                setattr(config, field, changes[field])
        db.session.flush()

    def _effective(self, session: RaclottoSession) -> dict[str, EventConfig]:
        """Per event type, the party's config of a shared type, else the session's own, else the global one.

        Of duplicates the oldest, as saving does.
        """
        effective: dict[str, EventConfig] = {}
        if session.party is not None:
            for config in self.party_configs(session.party):
                if config.event_type in SHARED_EVENT_TYPES:
                    effective.setdefault(config.event_type, config)
        for config in sorted(self._configs.visible_to(session.id), key=lambda config: config.session_id is None):
            effective.setdefault(config.event_type, config)
        return effective

    def _fires_in(self, session: RaclottoSession, event_type: str) -> bool:
        """Whether another place of the party takes in a shared announcement: active, with the type enabled."""
        return session.active and self.enabled(session, event_type)

    @staticmethod
    def _announcements(triggered: Triggered | Sequence[Triggered] | None) -> Sequence[Triggered]:
        if triggered is None:
            return ()
        return (triggered,) if isinstance(triggered, Triggered) else triggered

    @staticmethod
    def _cooldown(evaluator: EventEvaluator, config: EventConfig | None) -> timedelta:
        if config is not None and config.frequency_minutes is not None:
            # One stored earlier may be longer than any date reaches back.
            return timedelta(minutes=min(config.frequency_minutes, MAX_FREQUENCY_MINUTES))
        return evaluator.cooldown
