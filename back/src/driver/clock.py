"""The server's one time zone: what `datetime.now()` and `date.today()` mean, wherever the server runs.

Stored times are naive and in this zone; responses add its offset (`Timestamp` in ``dto/base.py``),
so a browser elsewhere reads the same moment.
"""

import os
import time
from datetime import UTC, datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

DEFAULT_TIMEZONE = "Europe/Berlin"


def utc_now() -> datetime:
    """Naive like every stored time, but in UTC: for what is compared rather than shown, as no hour comes twice."""
    return datetime.now(UTC).replace(tzinfo=None)


def as_utc(stored: datetime) -> datetime:
    """A stored time in UTC; of the hour that comes twice in autumn, the first, or the second with ``fold=1``."""
    return stored.astimezone(UTC).replace(tzinfo=None)


def is_timezone(name: str) -> bool:
    try:
        ZoneInfo(name)
    except ZoneInfoNotFoundError, ValueError, OSError:
        return False
    return True


def use_timezone(name: str) -> None:
    """Make ``name`` the process's local time zone."""
    os.environ["TZ"] = name
    time.tzset()
