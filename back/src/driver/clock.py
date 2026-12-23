"""The server's one time zone: what `datetime.now()` and `date.today()` mean, wherever the server runs.

Stored times are naive and in this zone; responses add its offset (`Timestamp` in ``dto/base.py``),
so a browser elsewhere reads the same moment.
"""

import os
import time
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

DEFAULT_TIMEZONE = "Europe/Berlin"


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
