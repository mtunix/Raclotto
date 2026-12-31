from pydantic import Field

from back.src.dto.base import Name, RequestDto, ResponseDto, Timestamp
from back.src.dto.user import DietBody, UserSummaryDto
from back.src.entity.party import Party
from back.src.entity.raclotto_session import RaclottoSession
from back.src.interactor.event_data import Greeting
from back.src.interactor.permissions import Permissions
from back.src.interactor.sessions import Member, MemberRole


class SessionSummaryDto(ResponseDto):
    """A session named among others, as in its party."""

    id: int
    key: str
    name: str
    active: bool
    # Whether the viewer manages it, as its creator, a co-host or an admin.
    may_manage: bool

    @classmethod
    def of(cls, session: RaclottoSession, viewer: Permissions) -> SessionSummaryDto:
        return cls(
            id=session.id,
            key=session.key,
            name=session.name,
            active=session.active,
            may_manage=viewer.may_manage_session(session),
        )


class PartyDto(ResponseDto):
    id: int
    # In the order they were created, closed ones included.
    sessions: list[SessionSummaryDto]

    @classmethod
    def of(cls, party: Party, viewer: Permissions) -> PartyDto:
        return cls(id=party.id, sessions=[SessionSummaryDto.of(session, viewer) for session in party.sessions])


class SessionDto(ResponseDto):
    id: int
    key: str
    name: str
    timestamp: Timestamp
    # Closed sessions are inactive until someone reactivates them.
    active: bool
    # Whether the viewer manages it, as its creator, a co-host or an admin.
    may_manage: bool
    # Whether they may delete it, and choose who manages it too: a co-host may not.
    may_delete: bool
    # Whether they may cheer to its party's other sessions in its name: its members, no admin from outside.
    may_cheer: bool
    # What the session's join link carries; anyone with it may join as a guest while the session is active.
    # Null unless the viewer is a member of the session, an admin or a display paired with it.
    join_code: str | None
    # The sessions it is followed together with, itself among them; null outside a party.
    party: PartyDto | None

    @classmethod
    def of(cls, session: RaclottoSession, viewer: Permissions) -> SessionDto:
        """``viewer`` is asked about any number of sessions with one query."""
        return cls(
            id=session.id,
            key=session.key,
            name=session.name,
            timestamp=session.timestamp,
            active=session.active,
            may_manage=viewer.may_manage_session(session),
            may_delete=viewer.may_delete_session(session),
            may_cheer=viewer.may_cheer(session),
            join_code=session.join_code if viewer.may_share_join_link(session) else None,
            party=PartyDto.of(session.party, viewer) if session.party is not None else None,
        )


class SessionMemberDto(ResponseDto):
    """Somebody in the session and their part in it, for whoever manages it: it tells who has no phone."""

    user: UserSummaryDto
    role: MemberRole

    @classmethod
    def of(cls, member: Member) -> SessionMemberDto:
        return cls(user=UserSummaryDto.of(member.user), role=member.role)


class CheerBody(RequestDto):
    """A greeting for another active session of the same party; the browser has the words."""

    to_session_id: int
    greeting: Greeting


class SessionKeyQuery(RequestDto):
    session_key: str = Field(min_length=1)


class SessionFilterQuery(RequestDto):
    # Missing: every session.
    session_key: str | None = Field(default=None, min_length=1)


class ListSessionsQuery(RequestDto):
    include_inactive: bool = False


class CreateSessionBody(RequestDto):
    name: Name


class UpdateSessionBody(RequestDto):
    name: Name


class SessionKeyBody(RequestDto):
    key: str = Field(min_length=1)


class LinkSessionBody(RequestDto):
    # The session to link with: it joins this one's party, or this one joins its.
    session_id: int


class SeatGuestBody(DietBody):
    """Somebody without a phone. Every flag is required: they can't correct one the client forgot."""

    name: Name
    meat: bool
    vegetarian: bool
    vegan: bool
    fish: bool
    histamine: bool
    fructose: bool
    lactose: bool
    gluten: bool
    nuts: bool
    egg: bool
    shellfish: bool
    # The name is that of somebody seated before, and it is them (409 `guest_known`): this diet replaces theirs.
    same_person: bool = False
