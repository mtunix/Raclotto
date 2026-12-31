from collections.abc import Iterator
from contextlib import contextmanager
from math import ceil

from back.src.api.base_api import ApiError, ApiErrorCode
from back.src.auth.middleware import get_current_display, get_current_user
from back.src.auth.throttle import SlidingWindow
from back.src.interactor.permissions import Forbidden, Permissions


def permissions() -> Permissions:
    """What whoever is asking may do, a user or a display; only behind `@require_auth` or one of its like."""
    return Permissions(get_current_display() or get_current_user())


@contextmanager
def guarded() -> Iterator[None]:
    """A `Forbidden` raised inside becomes a 403; declare 403 in the endpoint's `errors=`."""
    try:
        yield
    except Forbidden as error:
        raise ApiError(ApiErrorCode.forbidden, status=403, title="Forbidden", detail=str(error)) from error


@contextmanager
def within(limit: SlidingWindow, title: str, detail: str, key: str | None = None) -> Iterator[None]:
    """One use of ``limit`` by the signed-in user, or whatever ``key`` names; counted only if it succeeds.

    Past the limit a 429, for `errors=`.
    """
    key = key or str(get_current_user().id)
    wait = limit.take(key)
    if wait is not None:
        seconds = ceil(wait.total_seconds())
        later = f"{ceil(seconds / 60)} minutes" if seconds > 60 else f"{seconds} seconds"
        raise ApiError(
            ApiErrorCode.too_many_requests,
            status=429,
            title=title,
            detail=f"{detail}; try again in {later}",
        )
    try:
        yield
    except BaseException:
        limit.give_back(key)
        raise
