"""Throttles: what one key did within a sliding window, and how long it waits once it did too much.

The login throttle refuses more sign-ins after too many failed ones for one account from one address.

The link throttle does the same for wrong invite tokens and, counted apart, wrong join codes, per address alone:
everybody at a table shares one, so it takes many of them (ADR 0020).

    throttle = LoginThrottle()
    throttle.retry_after(key)   # None, or how long until the next attempt counts
    throttle.failed(key)        # after a wrong password
    throttle.succeeded(key)     # after a right one: the failures are forgotten

The generation limit allows each user a few generated pictures per rolling hour, all endpoints together.
A generation takes its place when it starts, in the same step as the check, so concurrent requests
can't overshoot the limit; one that fails gives its place back, so only pictures made count.

    limit = GenerationLimit()
    limit.take(key)             # None, and the generation counts; or how long until one may start
    limit.give_back(key)        # the generation failed

The photo limit counts each user's uploads of pan photos the same way, the cheer limit each session's greetings to the
other sessions of its party, whoever sends them, the display limit each network's new displays. The pairing throttle
counts wrong pairing codes for the user who types them and for their network (ADR 0026).

All live in memory, which fits the single waitress process; a restart forgets them.
"""

from collections.abc import Callable
from datetime import datetime, timedelta
from ipaddress import IPv4Address, ip_address, ip_network
from threading import Lock

from flask import current_app

MAX_FAILURES = 5
WINDOW = timedelta(minutes=15)
# Nobody guesses a link, and old ones may still hang on a wall.
MAX_WRONG_LINKS = 50
MAX_GENERATIONS = 5
GENERATION_WINDOW = timedelta(hours=1)
MAX_PHOTOS = 30
PHOTO_WINDOW = timedelta(hours=1)
MAX_CHEERS = 1
CHEER_WINDOW = timedelta(seconds=15)
# A waiting screen takes one every five minutes; several may stand behind one address.
MAX_DISPLAYS = 40
MAX_WRONG_CODES = 20
# Past this many keys, a record first drops the keys whose records are all outside the window.
SWEEP_ABOVE = 10_000


class SlidingWindow:
    """What each key did within the last ``window``; at ``limit`` times, it waits until the oldest leaves it."""

    def __init__(self, limit: int, window: timedelta, clock: Callable[[], datetime], sweep_above: int):
        self._limit = limit
        self._sweep_above = sweep_above
        self._window = window
        self._clock = clock
        self._records: dict[str, list[datetime]] = {}
        self._lock = Lock()

    def retry_after(self, key: str) -> timedelta | None:
        with self._lock:
            return self._wait(key)

    def record(self, key: str) -> None:
        with self._lock:
            self._record(key)

    def take(self, key: str) -> timedelta | None:
        """Records unless ``key`` has to wait, and returns the wait."""
        with self._lock:
            wait = self._wait(key)
            if wait is None:
                self._record(key)
            return wait

    def give_back(self, key: str) -> None:
        """Drops the latest record of ``key``."""
        with self._lock:
            records = self._records.get(key, [])
            if len(records) > 1:
                records.pop()
            else:
                self._records.pop(key, None)

    def forget(self, key: str) -> None:
        with self._lock:
            self._records.pop(key, None)

    def tracked(self) -> int:
        """How many keys have records."""
        return len(self._records)

    def _wait(self, key: str) -> timedelta | None:
        recent = self._recent(key)
        if len(recent) < self._limit:
            return None
        return recent[0] + self._window - self._clock()

    def _record(self, key: str) -> None:
        if len(self._records) > self._sweep_above:
            for stale in list(self._records):
                self._recent(stale)
        self._records[key] = [*self._recent(key), self._clock()]

    def _recent(self, key: str) -> list[datetime]:
        since = self._clock() - self._window
        recent = [at for at in self._records.get(key, []) if at > since]
        if recent:
            self._records[key] = recent
        else:
            self._records.pop(key, None)
        return recent


class LoginThrottle(SlidingWindow):
    def __init__(
        self,
        max_failures: int = MAX_FAILURES,
        window: timedelta = WINDOW,
        clock: Callable[[], datetime] = datetime.now,
        sweep_above: int = SWEEP_ABOVE,
    ):
        super().__init__(max_failures, window, clock, sweep_above)

    def failed(self, key: str) -> None:
        self.record(key)

    def succeeded(self, key: str) -> None:
        self.forget(key)


class GenerationLimit(SlidingWindow):
    def __init__(
        self,
        max_generations: int = MAX_GENERATIONS,
        window: timedelta = GENERATION_WINDOW,
        clock: Callable[[], datetime] = datetime.now,
        sweep_above: int = SWEEP_ABOVE,
    ):
        super().__init__(max_generations, window, clock, sweep_above)


class PhotoLimit(SlidingWindow):
    def __init__(
        self,
        max_photos: int = MAX_PHOTOS,
        window: timedelta = PHOTO_WINDOW,
        clock: Callable[[], datetime] = datetime.now,
        sweep_above: int = SWEEP_ABOVE,
    ):
        super().__init__(max_photos, window, clock, sweep_above)


class CheerLimit(SlidingWindow):
    def __init__(
        self,
        max_cheers: int = MAX_CHEERS,
        window: timedelta = CHEER_WINDOW,
        clock: Callable[[], datetime] = datetime.now,
        sweep_above: int = SWEEP_ABOVE,
    ):
        super().__init__(max_cheers, window, clock, sweep_above)


class DisplayLimit(SlidingWindow):
    def __init__(
        self,
        max_displays: int = MAX_DISPLAYS,
        window: timedelta = WINDOW,
        clock: Callable[[], datetime] = datetime.now,
        sweep_above: int = SWEEP_ABOVE,
    ):
        super().__init__(max_displays, window, clock, sweep_above)


def network_of(address: str) -> str:
    """What one household or server has: an IPv4 address, or the /64 that it picks its IPv6 addresses from."""
    try:
        ip = ip_address(address)
    except ValueError:
        return address
    if isinstance(ip, IPv4Address):
        return str(ip)
    return str(ip.ipv4_mapped or ip_network((ip, 64), strict=False))


def login_throttle() -> LoginThrottle:
    """The current app's throttle, made on first use."""
    throttle: LoginThrottle = current_app.extensions.setdefault("login_throttle", LoginThrottle())
    return throttle


def link_throttle() -> LoginThrottle:
    """The current app's throttle on wrong invite and join links, made on first use."""
    throttle: LoginThrottle = current_app.extensions.setdefault("link_throttle", LoginThrottle(MAX_WRONG_LINKS))
    return throttle


def generation_limit() -> GenerationLimit:
    """The current app's generation limit, made on first use; apart from the login throttle."""
    limit: GenerationLimit = current_app.extensions.setdefault("generation_limit", GenerationLimit())
    return limit


def photo_limit() -> PhotoLimit:
    """The current app's limit on pan photos, made on first use."""
    limit: PhotoLimit = current_app.extensions.setdefault("photo_limit", PhotoLimit())
    return limit


def cheer_limit() -> CheerLimit:
    """The current app's limit on cheers, made on first use."""
    limit: CheerLimit = current_app.extensions.setdefault("cheer_limit", CheerLimit())
    return limit


def display_limit() -> DisplayLimit:
    """The current app's limit on new displays, made on first use."""
    limit: DisplayLimit = current_app.extensions.setdefault("display_limit", DisplayLimit())
    return limit


def pairing_throttle() -> LoginThrottle:
    """The current app's throttle on wrong pairing codes, made on first use."""
    throttle: LoginThrottle = current_app.extensions.setdefault("pairing_throttle", LoginThrottle(MAX_WRONG_CODES))
    return throttle
