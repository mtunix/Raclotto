from back.src.api.base_api import ApiErrorCode, BaseApi, ErrorSpec, found
from back.src.api.guard import guarded, permissions, within
from back.src.auth.middleware import get_current_user, require_auth
from back.src.auth.throttle import cheer_limit
from back.src.dto.personal_recap import PersonalRecapDto
from back.src.dto.session import (
    CheerBody,
    CreateSessionBody,
    LinkSessionBody,
    ListSessionsQuery,
    SeatGuestBody,
    SessionDto,
    SessionKeyBody,
    SessionKeyQuery,
    SessionMemberDto,
    UpdateSessionBody,
)
from back.src.dto.session_recap import SessionRecapDto
from back.src.dto.user import UserSummaryDto
from back.src.entity.raclotto_session import RaclottoSession
from back.src.interactor.accounts import AccountError, Accounts
from back.src.interactor.cheers import CheerError, Cheers
from back.src.interactor.parties import Parties, PartyConflictError
from back.src.interactor.personal_recap import PersonalRecaps
from back.src.interactor.session_recap import SessionRecaps
from back.src.interactor.sessions import CoHostError, Sessions
from back.src.repository.session_repository import SessionRepository
from back.src.repository.user_repository import UserRepository

_PARTY_CONFLICT = ErrorSpec(ApiErrorCode.party_conflict, 409, "Conflict")


class SessionApi(BaseApi):
    """Anyone signed in may create, list and read sessions; only whoever manages one may change it.

    Deleting it and choosing its co-hosts stay with its creator and admins.
    """

    url_prefix = "/sessions"

    def __init__(self) -> None:
        super().__init__()
        self.repository = SessionRepository()
        self.users = UserRepository()

    def _session(self, session_id: int) -> RaclottoSession:
        return found(self.repository.by_id(session_id), "Session")

    def _managed(self, record: RaclottoSession | None) -> RaclottoSession:
        session = found(record, "Session")
        with guarded():
            permissions().manage_session(session)
        return session

    @BaseApi.endpoint("", ["POST"], body=CreateSessionBody, response=SessionDto, operation_id="createSession")
    @require_auth
    def create_session(self, body: CreateSessionBody) -> SessionDto:
        """Create a session; its creator joins it."""
        return SessionDto.of(Sessions().create(get_current_user(), body.name), permissions())

    @BaseApi.endpoint("", ["GET"], query=ListSessionsQuery, response=list[SessionDto], operation_id="listSessions")
    @require_auth
    def list_sessions(self, query: ListSessionsQuery) -> list[SessionDto]:
        """List the active sessions, or every session."""
        sessions = self.repository.all_sessions() if query.include_inactive else self.repository.active_sessions()
        viewer = permissions()
        return [SessionDto.of(session, viewer) for session in sessions]

    @BaseApi.endpoint("/<int:session_id>", ["GET"], response=SessionDto, operation_id="getSession", errors=(404,))
    @require_auth
    def get_session(self, session_id: int) -> SessionDto:
        """Get a session by id."""
        return SessionDto.of(self._session(session_id), permissions())

    @BaseApi.endpoint(
        "/by-key",
        ["GET"],
        query=SessionKeyQuery,
        response=SessionDto,
        operation_id="getSessionByKey",
        errors=(404,),
        revalidated=True,
    )
    @require_auth
    def get_session_by_key(self, query: SessionKeyQuery) -> SessionDto:
        """Get a session by its key."""
        return SessionDto.of(found(self.repository.by_key(query.session_key), "Session"), permissions())

    @BaseApi.endpoint(
        "/recap",
        ["GET"],
        query=SessionKeyQuery,
        response=SessionRecapDto,
        operation_id="getSessionRecap",
        errors=(404,),
    )
    @require_auth
    def get_recap(self, query: SessionKeyQuery) -> SessionRecapDto:
        """Sum up a session: best, worst and boldest pan, favorite ingredient, and each participant."""
        session = found(self.repository.by_key(query.session_key), "Session")
        return SessionRecapDto.of(SessionRecaps().of(session), permissions())

    @BaseApi.endpoint(
        "/recap/me",
        ["GET"],
        query=SessionKeyQuery,
        response=PersonalRecapDto,
        operation_id="getMyRecap",
        errors=(404,),
    )
    @require_auth
    def get_my_recap(self, query: SessionKeyQuery) -> PersonalRecapDto:
        """Sum up a session for the signed-in user; 0 pans when they have none there. Nobody can ask for another's."""
        session = found(self.repository.by_key(query.session_key), "Session")
        return PersonalRecapDto.of(PersonalRecaps().of(session, get_current_user()), permissions())

    @BaseApi.endpoint(
        "/<int:session_id>",
        ["PATCH"],
        body=UpdateSessionBody,
        response=SessionDto,
        operation_id="updateSession",
        errors=(403, 404),
    )
    @require_auth
    def update_session(self, session_id: int, body: UpdateSessionBody) -> SessionDto:
        """Rename a session."""
        session = self._managed(self.repository.by_id(session_id))
        Sessions().rename(session, body.name)
        return SessionDto.of(session, permissions())

    @BaseApi.endpoint("/<int:session_id>", ["DELETE"], status=204, operation_id="deleteSession", errors=(403, 404))
    @require_auth
    def delete_session(self, session_id: int) -> None:
        """Delete a session; not for a co-host."""
        session = self._session(session_id)
        with guarded():
            permissions().delete_session(session)
        Sessions().delete(session, get_current_user())

    @BaseApi.endpoint(
        "/close", ["POST"], body=SessionKeyBody, response=SessionDto, operation_id="closeSession", errors=(403, 404)
    )
    @require_auth
    def close_session(self, body: SessionKeyBody) -> SessionDto:
        """Close a session; achievements that wait for the end are judged."""
        session = self._managed(self.repository.by_key(body.key))
        Sessions().close(session, get_current_user())
        return SessionDto.of(session, permissions())

    @BaseApi.endpoint(
        "/reactivate",
        ["POST"],
        body=SessionKeyBody,
        response=SessionDto,
        operation_id="reactivateSession",
        errors=(403, 404),
    )
    @require_auth
    def reactivate_session(self, body: SessionKeyBody) -> SessionDto:
        """Reopen a closed session."""
        session = self._managed(self.repository.by_key(body.key))
        Sessions().reactivate(session)
        return SessionDto.of(session, permissions())

    @BaseApi.endpoint(
        "/<int:session_id>/party",
        ["POST"],
        body=LinkSessionBody,
        response=SessionDto,
        operation_id="linkSessions",
        errors=(403, 404),
        raises={PartyConflictError: _PARTY_CONFLICT},
    )
    @require_auth
    def link_sessions(self, session_id: int, body: LinkSessionBody) -> SessionDto:
        """Link two sessions into a party: one joins the other's, or both form a new one."""
        session = self._session(session_id)
        other = self._session(body.session_id)
        with guarded():
            permissions().link_sessions(session, other)
        Parties().link(session, other)
        return SessionDto.of(session, permissions())

    @BaseApi.endpoint(
        "/<int:session_id>/party", ["DELETE"], status=204, operation_id="unlinkSession", errors=(403, 404)
    )
    @require_auth
    def unlink_session(self, session_id: int) -> None:
        """Take a session out of its party; a party left with one session is dissolved."""
        Parties().unlink(self._managed(self.repository.by_id(session_id)))

    @BaseApi.endpoint(
        "/<int:session_id>/cheers",
        ["POST"],
        body=CheerBody,
        status=204,
        operation_id="sendCheer",
        errors=(403, 404, 409, 429),
        raises={CheerError: ErrorSpec(ApiErrorCode.not_in_party, 409, "Not in the party")},
    )
    @require_auth
    def send_cheer(self, session_id: int, body: CheerBody) -> None:
        """Greet another active session of the same party; a table sends one every few seconds, whoever does."""
        session, other = self._session(session_id), self._session(body.to_session_id)
        with guarded():
            permissions().cheer(session)
        with within(cheer_limit(), "Too many cheers", "The table has just sent a greeting", key=str(session.id)):
            Cheers().send(get_current_user(), session, other, body.greeting)

    @BaseApi.endpoint(
        "/<int:session_id>/members",
        ["GET"],
        response=list[SessionMemberDto],
        operation_id="listSessionMembers",
        errors=(403, 404),
        revalidated=True,
    )
    @require_auth
    def list_members(self, session_id: int) -> list[SessionMemberDto]:
        """Everybody in the session and who manages it, for whoever does: its creator first, then by name."""
        session = self._managed(self.repository.by_id(session_id))
        return [SessionMemberDto.of(member) for member in Sessions().members(session)]

    @BaseApi.endpoint(
        "/<int:session_id>/co-hosts/<int:user_id>",
        ["PUT"],
        status=204,
        operation_id="appointCoHost",
        errors=(403, 404),
        raises={
            CoHostError.Kind.NOT_A_MEMBER: ErrorSpec(ApiErrorCode.resource_not_found, 404, "Member not found"),
            CoHostError.Kind.SEATED: ErrorSpec(ApiErrorCode.incorrect_parameters, 400, "Has no phone"),
            CoHostError.Kind.CREATOR: ErrorSpec(ApiErrorCode.incorrect_parameters, 400, "Is the creator"),
        },
    )
    @require_auth
    def appoint_co_host(self, session_id: int, user_id: int) -> None:
        """Let a member manage the session too."""
        session = self._session(session_id)
        with guarded():
            permissions().appoint_co_hosts(session)
        Sessions().appoint_co_host(found(self.users.by_id(user_id), "Member"), session)

    @BaseApi.endpoint(
        "/<int:session_id>/co-hosts/<int:user_id>",
        ["DELETE"],
        status=204,
        operation_id="dismissCoHost",
        errors=(403, 404),
    )
    @require_auth
    def dismiss_co_host(self, session_id: int, user_id: int) -> None:
        """Let a co-host manage the session no longer; a co-host steps down with it."""
        session, co_host = self._session(session_id), found(self.users.by_id(user_id), "Member")
        with guarded():
            permissions().dismiss_co_host(session, co_host)
        Sessions().dismiss_co_host(co_host, session)

    @BaseApi.endpoint(
        "/<int:session_id>/guests",
        ["POST"],
        body=SeatGuestBody,
        response=UserSummaryDto,
        operation_id="seatGuest",
        errors=(403, 404, 409),
        raises={
            AccountError.Kind.TAKEN: ErrorSpec(
                ApiErrorCode.incorrect_parameters,
                400,
                "Name taken",
                "A user with this name already exists",
                pointer="/body/name",
            ),
            AccountError.Kind.SEATED_BEFORE: ErrorSpec(
                ApiErrorCode.guest_known,
                409,
                "Guest known",
                "Somebody of this name was seated before; same_person says it is them",
                pointer="/body/name",
            ),
        },
    )
    @require_auth
    def seat_guest(self, session_id: int, body: SeatGuestBody) -> UserSummaryDto:
        """Add somebody without a phone to a session, for its rounds, or state the diet of one of them anew."""
        session = self._session(session_id)
        with guarded():
            permissions().seat_guest(session)
        guest = Accounts().seat(get_current_user(), session, body.name, body.diet(), body.same_person)
        return UserSummaryDto.of(guest)

    @BaseApi.endpoint(
        "/<int:session_id>/guests",
        ["GET"],
        response=list[UserSummaryDto],
        operation_id="listSeatedGuests",
        errors=(403, 404),
        revalidated=True,
    )
    @require_auth
    def list_seated_guests(self, session_id: int) -> list[UserSummaryDto]:
        """The session's guests without a phone, for whoever may state their diet anew; it says nothing about it."""
        session = self._session(session_id)
        with guarded():
            permissions().seat_guest(session)
        guests = self.users.seated_in(session.id)
        return [UserSummaryDto.of(guest) for guest in guests]
