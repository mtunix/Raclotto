from pydantic import Field

from back.src.dto.base import Name, RequestDto, RequestId, ResponseDto
from back.src.dto.session import SessionDto
from back.src.dto.user import DietBody, MeDto, UploadedPicture

MIN_PASSWORD_LENGTH = 8


class LoginBody(RequestDto):
    name_or_email: str = Field(min_length=1)
    password: str = Field(min_length=1)


class RegisterBody(DietBody):
    """Sign up with an unused invite; the email is optional and only another way to sign in.
    Without a diet they tolerate every allergen."""

    token: str = Field(min_length=1)
    email: str | None = None
    name: Name
    password: str = Field(min_length=MIN_PASSWORD_LENGTH)
    profile_picture: UploadedPicture | None = None


class ChangePasswordBody(RequestDto):
    current_password: str = Field(min_length=1)
    new_password: str = Field(min_length=MIN_PASSWORD_LENGTH)


class AuthResultDto(ResponseDto):
    token: str
    user: MeDto


class TokenDto(ResponseDto):
    token: str


class JoinBody(DietBody):
    """Join a session as a guest: a name is all it takes. Without a diet they tolerate every allergen."""

    join_code: str = Field(min_length=1)
    name: Name
    profile_picture: UploadedPicture | None = None
    # Only whoever joined with it gets their guest again; missing on pages from before.
    join_id: RequestId | None = None


class JoinLookupDto(ResponseDto):
    """The session a join link opens."""

    session_id: int
    session_name: str
    # A closed session takes no new guests.
    active: bool


class JoinResultDto(ResponseDto):
    token: str
    user: MeDto
    session: SessionDto


class ClaimAccountBody(RequestDto):
    """Keep a guest account: a password, and optionally an email to sign in with."""

    password: str = Field(min_length=MIN_PASSWORD_LENGTH)
    email: str | None = None
