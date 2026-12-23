from back.src.dto.base import ResponseDto, Timestamp


class InviteDto(ResponseDto):
    """An invite as its creator sees it; the token is what the registration link carries."""

    id: int
    token: str
    created_at: Timestamp
    expires_at: Timestamp
    is_used: bool
    used_at: Timestamp | None


class InviteLookupDto(ResponseDto):
    """What the registration page shows for a valid invite link."""

    expires_at: Timestamp
