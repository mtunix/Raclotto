from datetime import datetime

from pydantic import Field

from back.src.dto.base import RequestDto, ResponseDto
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.permissions import Permissions


class SessionDto(ResponseDto):
    id: int
    key: str
    name: str
    timestamp: datetime
    # Closed sessions are inactive until someone reactivates them.
    active: bool
    # Null for sessions created without a signed-in creator.
    created_by_user_id: int | None
    # What the session's join link carries; anyone with it may join as a guest while the session is active.
    # Null unless the viewer is a member of the session or an admin.
    join_code: str | None

    @classmethod
    def of(cls, session: RaclottoSession, viewer: User) -> SessionDto:
        return cls(
            id=session.id,
            key=session.key,
            name=session.name,
            timestamp=session.timestamp,
            active=session.active,
            created_by_user_id=session.created_by_user_id,
            join_code=session.join_code if Permissions(viewer).may_share_join_link(session) else None,
        )


class SessionKeyQuery(RequestDto):
    session_key: str = Field(min_length=1)


class SessionFilterQuery(RequestDto):
    # Missing: every session.
    session_key: str | None = Field(default=None, min_length=1)


class ListSessionsQuery(RequestDto):
    include_inactive: bool = False


class CreateSessionBody(RequestDto):
    name: str = Field(min_length=1)


class UpdateSessionBody(RequestDto):
    name: str = Field(min_length=1)


class SessionKeyBody(RequestDto):
    key: str = Field(min_length=1)
