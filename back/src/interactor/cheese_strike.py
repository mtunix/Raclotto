"""Cheese strike: for a quarter of an hour no roll of the session gets cheese.

    CheeseStrike().on(session)

It runs from the session's latest ``cheese_strike`` event, by the clock, and also while the session is closed.
``PanRoll`` asks when a roll wants cheese and rolls the pan without it, and without its bonus, rather
than refuse the roll: a phone may not know of the strike yet. Only rolled cheese is on strike; ingredients that are
cheese are drawn as ever. Read-only.
"""

from collections.abc import Callable
from datetime import datetime, timedelta

from back.src.driver.clock import as_utc
from back.src.entity.raclotto_session import RaclottoSession
from back.src.repository.event_repository import EventRepository

EVENT_TYPE = "cheese_strike"
DURATION = timedelta(minutes=15)


class CheeseStrike:
    def __init__(self, clock: Callable[[], datetime] = datetime.now) -> None:
        self._clock = clock
        self._events = EventRepository()

    def on(self, session: RaclottoSession) -> bool:
        event = self._events.latest(session.id, EVENT_TYPE)
        # In UTC, or a strike called just before the clock goes back would last an hour longer.
        # Called in the second of the two hours, it counts as called in the first and is over at once.
        return event is not None and as_utc(self._clock()) - as_utc(event.created_at) < DURATION
