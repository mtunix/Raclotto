from datetime import timedelta
from math import ceil

from flask import request

from back.src.api.base_api import ApiError, ApiErrorCode, BaseApi, ErrorSpec, found
from back.src.api.guard import guarded, permissions
from back.src.auth.middleware import get_current_display, get_current_user, require_auth, require_display
from back.src.auth.throttle import display_limit, network_of, pairing_throttle
from back.src.dto.display import DisplayDto, DisplayStateDto, NewDisplayDto, OpenDisplayBody, PairDisplayBody
from back.src.dto.session import SessionKeyQuery
from back.src.entity.raclotto_session import RaclottoSession
from back.src.interactor.displays import DisplayError, Displays
from back.src.repository.display_repository import DisplayRepository
from back.src.repository.session_repository import SessionRepository


def _refuse_for(wait: timedelta | None, detail: str) -> None:
    if wait is not None:
        raise ApiError(
            ApiErrorCode.too_many_requests,
            status=429,
            title="Too many attempts",
            detail=f"{detail}; try again in {ceil(wait.total_seconds() / 60)} minutes",
        )


def _network() -> str:
    return network_of(request.remote_addr or "")


class DisplayApi(BaseApi):
    """A screen gets a code without signing in; whoever manages a session types it, lists its screens, unpairs one."""

    url_prefix = "/displays"

    def __init__(self) -> None:
        super().__init__()
        self.displays = DisplayRepository()
        self.sessions = SessionRepository()

    def _managed(self, record: RaclottoSession | None) -> RaclottoSession:
        session = found(record, "Session")
        with guarded():
            permissions().manage_displays(session)
        return session

    @BaseApi.endpoint(
        "", ["POST"], body=OpenDisplayBody, response=NewDisplayDto, operation_id="openDisplay", errors=(429,)
    )
    def open_display(self, body: OpenDisplayBody) -> NewDisplayDto:
        """Make a display that waits to be paired: its token, told only now, and a code valid for five minutes."""
        _refuse_for(display_limit().take(_network()), "Too many new screens")
        return NewDisplayDto.of(*Displays().open(body.replaces))

    @BaseApi.endpoint("/me", ["GET"], response=DisplayStateDto, operation_id="getDisplayState", revalidated=True)
    @require_display
    def get_state(self) -> DisplayStateDto:
        """Whether the asking display waits, with its code, or is paired, with its session; 401 once it is neither."""
        return DisplayStateDto.of(found(get_current_display(), "Display"))

    @BaseApi.endpoint(
        "",
        ["GET"],
        query=SessionKeyQuery,
        response=list[DisplayDto],
        operation_id="listDisplays",
        errors=(403, 404),
    )
    @require_auth
    def list_displays(self, query: SessionKeyQuery) -> list[DisplayDto]:
        """List the screens paired with a session, the first one first, for whoever manages it."""
        session = self._managed(self.sessions.by_key(query.session_key))
        return [DisplayDto.of(display) for display in self.displays.of_session(session.id)]

    @BaseApi.endpoint(
        "/pair",
        ["POST"],
        body=PairDisplayBody,
        response=DisplayDto,
        operation_id="pairDisplay",
        errors=(403, 404, 409, 429),
        raises={
            DisplayError.Kind.UNKNOWN_CODE: ErrorSpec(
                ApiErrorCode.pairing_code_unknown, 400, "Unknown code", pointer="/body/code"
            )
        },
    )
    @require_auth
    def pair_display(self, body: PairDisplayBody) -> DisplayDto:
        """Show a session on the screen that has this code; too many wrong ones pause the user and the address."""
        session = self._managed(self.sessions.by_key(body.session_key))
        user, throttle = get_current_user(), pairing_throttle()
        # The user, since an address is cheap, and the address, since a guest's account is.
        keys = (f"user|{user.id}", f"address|{_network()}")
        for key in keys:
            _refuse_for(throttle.retry_after(key), "Too many wrong codes")
        try:
            return DisplayDto.of(Displays().pair(user, session, body.code))
        except DisplayError:
            for key in keys:
                throttle.failed(key)
            raise

    @BaseApi.endpoint("/<int:display_id>", ["DELETE"], status=204, operation_id="unpairDisplay", errors=(403, 404))
    @require_auth
    def unpair_display(self, display_id: int) -> None:
        """Take a screen away from its session; it shows a new code."""
        display = found(self.displays.paired_by_id(display_id), "Display")
        self._managed(display.session)
        Displays().unpair(display)
