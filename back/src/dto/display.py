from datetime import UTC, datetime

from pydantic import Field

from back.src.dto.base import RequestDto, ResponseDto, Timestamp
from back.src.dto.session import SessionDto
from back.src.dto.user import Language, UserSummaryDto, language_of
from back.src.entity.display import Display
from back.src.interactor.permissions import Permissions


class PairingCodeDto(ResponseDto):
    """What a waiting screen shows, for whoever manages a session to type."""

    code: str
    expires_at: Timestamp

    @classmethod
    def of(cls, code: str, expires_at: datetime) -> PairingCodeDto:
        return cls(code=code, expires_at=expires_at.replace(tzinfo=UTC))


class NewDisplayDto(ResponseDto):
    # The bearer token of the display's own requests; it is told only this once.
    token: str
    waiting: PairingCodeDto

    @classmethod
    def of(cls, display: Display, token: str) -> NewDisplayDto:
        assert display.code is not None and display.code_expires_at is not None
        return cls(token=token, waiting=PairingCodeDto.of(display.code, display.code_expires_at))


class PairedSessionDto(ResponseDto):
    """The session a display shows, with its party and the join code: the screen stands at the table."""

    session: SessionDto
    # What whoever paired the display speaks; null once their account is gone.
    language: Language | None


class DisplayStateDto(ResponseDto):
    """How a display stands: exactly one of the two is set."""

    waiting: PairingCodeDto | None
    paired: PairedSessionDto | None

    @classmethod
    def of(cls, display: Display) -> DisplayStateDto:
        if display.session is not None:
            language = language_of(display.paired_by) if display.paired_by is not None else None
            session = SessionDto.of(display.session, Permissions(display))
            return cls(waiting=None, paired=PairedSessionDto(session=session, language=language))
        assert display.code is not None and display.code_expires_at is not None
        return cls(waiting=PairingCodeDto.of(display.code, display.code_expires_at), paired=None)


class DisplayDto(ResponseDto):
    """A paired screen, for whoever manages its session."""

    id: int
    paired_at: Timestamp
    # Null once their account is gone.
    paired_by: UserSummaryDto | None

    @classmethod
    def of(cls, display: Display) -> DisplayDto:
        assert display.paired_at is not None
        by = display.paired_by
        return cls(id=display.id, paired_at=display.paired_at, paired_by=UserSummaryDto.of(by) if by else None)


class OpenDisplayBody(RequestDto):
    # The token of the display this screen was before, which is gone with this.
    replaces: str | None = Field(default=None, max_length=100)


class PairDisplayBody(RequestDto):
    session_key: str = Field(min_length=1)
    # As somebody typed it: in any case, with spaces or dashes.
    code: str = Field(min_length=1, max_length=20)
