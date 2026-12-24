"""Session events: tell the module what happened, get back the events it announced.

    events = Events().record(PanRolled(pan, user, session))
    config = Events().configure("pan_swap", enabled=True, frequency_minutes=30, session=session)
    config = Events().configure("twin_pan", enabled=False, frequency_minutes=None, party=party)
    Events().change_config(config, {"frequency_minutes": None})
    Events().enabled(session, "golden_pan")
    Events().announce(session, "round", message, data)
    Events().announce(session, "allergen_added", message, data, only_for=user)

Which evaluators react to which fact, whether an event type is enabled for the
session, how often it may fire and storing what fired all live behind
``record``. A session's own config overrides the global one; for the event types
a party shares (``SHARED_EVENT_TYPES``), the party's own overrides both. A shared
event announces itself in other sessions of the party too, each that is active and
has the type enabled; ``record`` returns only the fact's session's. One roll
turns up at most one event of chance (``only_alone``). Two types outlast their announcement (``LASTING_EVENT_TYPES``),
``GoldenPan`` and ``CheeseStrike``: switching one off ends its effect and takes it out of ``pending``. ``announce``
stores an event another module decided on: no evaluator, config or cooldown has a say in it. Both
flush; the endpoint commits the request's transaction (ADR 0008).
"""

import logging
import random
from collections.abc import Callable, Mapping, Sequence
from datetime import UTC, datetime, timedelta
from typing import Any

from back.src.driver.database import db
from back.src.entity.event import Event
from back.src.entity.event_config import EventConfig
from back.src.entity.party import Party
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.cheese_strike import DURATION as STRIKE_LASTS
from back.src.interactor.event_data import EventData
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


def ends_at(event: Event) -> datetime | None:
    """When a trade can't be made any more or a strike is over; None for an event that no clock ends.

    Only the browser can go by it, as an unchanged answer isn't sent again (ADR 0013).
    """
    lasts = WINDOW if event.event_type in TRADES else None
    if event.event_type == CheeseStrikeEvaluator.event_type:
        lasts = STRIKE_LASTS
    # In UTC, or one just before the clock goes back would last an hour longer.
    return event.created_at.astimezone(UTC) + lasts if lasts is not None else None


class NotSharedError(ValueError):
    """A party config of an event type a party doesn't share."""


def default_evaluators(rng: random.Random | None = None) -> tuple[EventEvaluator, ...]:
    """Those that wait for a condition first: they are rarer than chance."""
    return (
        PanSwapEvaluator(),
        IngredientOfTheHourEvaluator(rng),
        TwinPanEvaluator(),
        GoldenPanEvaluator(rng),
        CheeseStrikeEvaluator(rng),
        SauceRouletteEvaluator(rng),
    )


# A day: longer than any evening.
MAX_FREQUENCY_MINUTES = 24 * 60


class Events:
    def __init__(
        self,
        evaluators: Sequence[EventEvaluator] | None = None,
        clock: Callable[[], datetime] = datetime.now,
    ):
        self._evaluators = tuple(evaluators) if evaluators is not None else default_evaluators()
        self._clock = clock
        self._events = EventRepository()
        self._configs = EventConfigRepository()

    def record(self, fact: Fact) -> list[Event]:
        """Ask every enabled evaluator that reacts to ``fact`` and is off cooldown; store what fires."""
        session = fact.session
        now = self._clock()
        configs = self._effective(session)
        announced: list[Event] = []
        for evaluator in self._evaluators:
            if not isinstance(fact, evaluator.reacts_to) or (evaluator.only_alone and announced):
                continue
            config = configs.get(evaluator.event_type)
            if config is not None and not config.enabled:
                continue
            if self._events.fired_since(session.id, evaluator.event_type, now - self._cooldown(evaluator, config)):
                continue
            try:
                triggered = evaluator.evaluate(fact)
            except Exception:
                # Events are garnish on a roll; a broken evaluator must not fail the roll.
                logger.exception("Event evaluator %s failed", evaluator.event_type)
                continue
            for announcement in self._announcements(triggered):
                target = announcement.session or session
                if target.id != session.id and not self._fires_in(target, evaluator.event_type):
                    continue
                event = Event(
                    session_id=target.id,
                    event_type=evaluator.event_type,
                    message=announcement.message,
                    data=dict(announcement.data),
                    created_at=now,
                )
                db.session.add(event)
                if target.id == session.id:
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

        None whose effect was switched off, and no trade that can't be made any more (``standing``).
        """
        pending = self._events.pending(session.id, user.id)
        lasting = {event.event_type for event in pending} & LASTING_EVENT_TYPES
        ended = {event_type for event_type in lasting if not self.enabled(session, event_type)}
        trades = {event.id for event in pending if event.event_type in TRADES}
        over = trades - {event.id for event in standing(event for event in pending if event.id in trades)}
        return [event for event in pending if event.event_type not in ended and event.id not in over]

    def enabled(self, session: RaclottoSession, event_type: str) -> bool:
        """Whether the event type is switched on for the session."""
        config = self._effective(session).get(event_type)
        return config is None or config.enabled

    def dismiss(self, event_id: int, user: User) -> bool:
        """Hide an event from ``user``; False when it does not exist or is hidden already."""
        return self._events.dismiss_for_user(event_id, user.id)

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
