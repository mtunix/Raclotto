from pydantic import Field

from back.src.dto.base import Name, RequestDto, ResponseDto, Timestamp
from back.src.dto.user import DietBody
from back.src.entity.party import Party
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.permissions import Permissions


class SessionSummaryDto(ResponseDto):
    """A session named among others, as in its party."""

    id: int
    key: str
    name: str
    active: bool
    created_by_user_id: int | None


class PartyDto(ResponseDto):
    id: int
    # In the order they were created, closed ones included.
    sessions: list[SessionSummaryDto]

    @classmethod
    def of(cls, party: Party) -> PartyDto:
        return cls(id=party.id, sessions=[SessionSummaryDto.model_validate(session) for session in party.sessions])


class SessionDto(ResponseDto):
    id: int
    key: str
    name: str
    timestamp: Timestamp
    # Closed sessions are inactive until someone reactivates them.
    active: bool
    # Null for sessions created without a signed-in creator.
    created_by_user_id: int | None
    # What the session's join link carries; anyone with it may join as a guest while the session is active.
    # Null unless the viewer is a member of the session, an admin or a display paired with it.
    join_code: str | None
    # The sessions it is followed together with, itself among them; null outside a party.
    party: PartyDto | None

    @classmethod
    def of(cls, session: RaclottoSession, viewer: User) -> SessionDto:
        return cls._of(session, shows_join_code=Permissions(viewer).may_share_join_link(session))

    @classmethod
    def on_display(cls, session: RaclottoSession) -> SessionDto:
        """As a paired display gets it, for everybody at the table to join."""
        return cls._of(session, shows_join_code=True)

    @classmethod
    def _of(cls, session: RaclottoSession, shows_join_code: bool) -> SessionDto:
        return cls(
            id=session.id,
            key=session.key,
            name=session.name,
            timestamp=session.timestamp,
            active=session.active,
            created_by_user_id=session.created_by_user_id,
            join_code=session.join_code if shows_join_code else None,
            party=PartyDto.of(session.party) if session.party is not None else None,
        )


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
