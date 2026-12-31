from collections.abc import Callable
from functools import wraps

from flask import g, request

from back.src.api.base_api import AUTH_GUARD, ApiError, ApiErrorCode
from back.src.auth.jwt import decode_token
from back.src.entity.display import Display
from back.src.entity.user import User
from back.src.repository.display_repository import DisplayRepository
from back.src.repository.user_repository import UserRepository


def get_current_user() -> User:
    """Get the current authenticated user from the request context; only where a user is asking."""
    user: User = g.current_user
    return user


def get_current_display() -> Display | None:
    """The display asking, only behind `@require_auth_or_display` or `@require_display`; None: it is a user."""
    display: Display | None = g.current_display
    return display


def _bearer_token() -> str:
    """The token of the Authorization header; raises ApiError (401)."""
    auth_header = request.headers.get("Authorization")
    if not auth_header:
        raise ApiError(
            ApiErrorCode.invalid_token,
            status=401,
            title="Authentication required",
            detail="Missing Authorization header",
        )

    # Extract token from "Bearer <token>" format
    try:
        return auth_header.split(" ")[1] if " " in auth_header else auth_header
    except IndexError as e:
        raise ApiError(
            ApiErrorCode.invalid_token,
            status=401,
            title="Invalid token format",
            detail="Authorization header must be in format 'Bearer <token>'",
        ) from e


def authenticate() -> User:
    """Resolve the request's bearer token to a user and store it on `g`; raises ApiError (401), also for a display's."""
    g.current_display = None
    token = _bearer_token()

    # Get secret key from app config
    from flask import current_app

    secret_key = current_app.config.get("JWT_SECRET_KEY")
    if not secret_key:
        raise ApiError(
            ApiErrorCode.invalid_token,
            status=500,
            title="Server configuration error",
            detail="JWT_SECRET_KEY not configured",
        )

    # Decode and verify token
    payload = decode_token(token, secret_key)
    if not payload:
        raise ApiError(
            ApiErrorCode.invalid_token,
            status=401,
            title="Invalid or expired token",
            detail="The provided token is invalid or has expired",
        )

    # Get user from database
    user_id = payload.get("user_id")
    if not user_id:
        raise ApiError(
            ApiErrorCode.invalid_token,
            status=401,
            title="Invalid token payload",
            detail="Token does not contain user_id",
        )

    user_repository = UserRepository()
    user = user_repository.by_id(user_id)
    if not user:
        raise ApiError(
            ApiErrorCode.invalid_token,
            status=401,
            title="User not found",
            detail="User associated with token no longer exists",
        )

    # Tokens from before token versions carry none and count as version 0.
    if payload.get("ver", 0) != user.token_version:
        raise ApiError(
            ApiErrorCode.invalid_token,
            status=401,
            title="Invalid or expired token",
            detail="The provided token was revoked",
        )

    # Store user in request context
    g.current_user = user
    return user


def authenticate_display() -> Display:
    """Resolve the request's bearer token to a display and store it on `g`; raises ApiError (401), also for a user's."""
    g.current_user = None
    display = DisplayRepository().by_token(_bearer_token())
    if display is None:
        raise ApiError(
            ApiErrorCode.invalid_token,
            status=401,
            title="Invalid or expired token",
            detail="The display was unpaired, or nobody paired it in time",
        )
    g.current_display = display
    return display


def authenticate_user_or_display() -> User | Display:
    """Resolve the bearer token to whoever it belongs to; raises ApiError 401, and 403 for what isn't the display's.

    A display may ask for its own session, by `session_key`, or for that session's party, by `party_id`, and for nothing
    else. That is decided here, ahead of the endpoint: also a 304 is an answer, and a handler can't forget it.
    """
    if not _bearer_token().startswith(Display.TOKEN_PREFIX):
        return authenticate()
    display = authenticate_display()
    session = display.session
    own = []
    if session is not None:
        own.append({"session_key": [session.key]})
        if session.party is not None:
            own.append({"party_id": [str(session.party.id)]})
    if request.args.to_dict(flat=False) not in own:
        raise ApiError(
            ApiErrorCode.forbidden,
            status=403,
            title="Forbidden",
            detail="A display shows only the session it is paired with, or its party",
        )
    return display


def require_auth[**P, R](func: Callable[P, R]) -> Callable[P, R]:
    """Decorator to require a signed-in user for an endpoint; a display is refused."""
    return _guarded_by(authenticate)(func)


def require_display[**P, R](func: Callable[P, R]) -> Callable[P, R]:
    """Decorator for what a display asks about itself; a user is refused."""
    return _guarded_by(authenticate_display)(func)


def require_auth_or_display[**P, R](func: Callable[P, R]) -> Callable[P, R]:
    """Decorator for the few GETs of a session or party that a display needs too; declare 403 in `errors=`.

    The handler has no `get_current_user()` when `get_current_display()` is asking, and its answer goes on a screen the
    whole table reads.
    """
    return _guarded_by(authenticate_user_or_display)(func)


def _guarded_by[**P, R](guard: Callable[[], object]) -> Callable[[Callable[P, R]], Callable[P, R]]:
    def decorator(func: Callable[P, R]) -> Callable[P, R]:
        @wraps(func)
        def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
            guard()
            return func(*args, **kwargs)

        setattr(wrapper, AUTH_GUARD, guard)
        return wrapper

    return decorator
