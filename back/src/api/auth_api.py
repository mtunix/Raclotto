from math import ceil

from flask import current_app, request

from back.src.api.base_api import ApiError, ApiErrorCode, BaseApi, ErrorSpec
from back.src.auth.jwt import generate_token
from back.src.auth.middleware import get_current_user, require_auth
from back.src.auth.throttle import LoginThrottle, link_throttle, login_throttle
from back.src.dto.auth import (
    AuthResultDto,
    ChangePasswordBody,
    ClaimAccountBody,
    JoinBody,
    JoinLookupDto,
    JoinResultDto,
    LoginBody,
    RegisterBody,
    TokenDto,
)
from back.src.dto.invite import InviteLookupDto
from back.src.dto.session import SessionDto
from back.src.dto.user import FrameOptionDto, MeDto, UpdateMeBody
from back.src.entity.user import User
from back.src.interactor.accounts import AccountError, Accounts
from back.src.interactor.card_frames import CardFrames, FrameLocked
from back.src.interactor.levels import Levels
from back.src.interactor.permissions import Permissions
from back.src.interactor.profile_pictures import PictureError


def _token(user: User) -> str:
    return generate_token(user.id, current_app.config["JWT_SECRET_KEY"], user.token_version)


def _me(user: User) -> MeDto:
    return MeDto.of(user, Levels().progress_of(user))


def _refuse_if_paused(throttle: LoginThrottle, key: str, attempts: str) -> None:
    wait = throttle.retry_after(key)
    if wait is not None:
        raise ApiError(
            ApiErrorCode.too_many_requests,
            status=429,
            title="Too many attempts",
            detail=f"Too many failed {attempts}; try again in {ceil(wait.total_seconds() / 60)} minutes",
        )


def _login_key(name: str) -> str:
    return f"{request.remote_addr}|{name.casefold()}"


# Per address alone: whoever guesses links tries many of them.
def _invite_key() -> str:
    return f"invite|{request.remote_addr}"


def _join_key() -> str:
    return f"join|{request.remote_addr}"


# What a token guess runs into; a taken name is not one.
_INVITE_GUESSES = {AccountError.Kind.UNKNOWN_INVITE, AccountError.Kind.SPENT_INVITE}
_INVALID_INVITE = "Invalid invite token"
_REGISTRATION_ERRORS = {
    AccountError.Kind.UNKNOWN_INVITE: ErrorSpec(
        ApiErrorCode.invalid_token, 400, _INVALID_INVITE, "The provided invite token does not exist"
    ),
    AccountError.Kind.SPENT_INVITE: ErrorSpec(
        ApiErrorCode.invalid_token, 400, _INVALID_INVITE, "The invite token has already been used or has expired"
    ),
    AccountError.Kind.TAKEN: ErrorSpec(
        ApiErrorCode.incorrect_parameters, 400, "User already exists", "A user with this email or name already exists"
    ),
}
_PICTURE_ERRORS = {
    PictureError.Kind.UNREADABLE: ErrorSpec(
        ApiErrorCode.picture_unreadable, 400, "Picture unreadable", pointer="/body/profile_picture"
    )
}
_UNKNOWN_JOIN_CODE = ErrorSpec(
    ApiErrorCode.invalid_token, 400, "Invalid join link", "The join link does not belong to any session"
)
_JOIN_ERRORS = {
    AccountError.Kind.UNKNOWN_JOIN_CODE: _UNKNOWN_JOIN_CODE,
    AccountError.Kind.TAKEN: _REGISTRATION_ERRORS[AccountError.Kind.TAKEN],
}
_INVITE_ERRORS = dict.fromkeys(
    _INVITE_GUESSES,
    ErrorSpec(
        ApiErrorCode.invalid_token,
        400,
        _INVALID_INVITE,
        "The invite token does not exist, has been used, or has expired",
    ),
)
_SIGN_IN_ERRORS = {
    AccountError.Kind.BAD_CREDENTIALS: ErrorSpec(
        ApiErrorCode.invalid_token, 401, "Invalid credentials", "Invalid email/name or password"
    )
}
# 400, not 401: the frontend signs out on a 401.
_PASSWORD_ERRORS = {
    AccountError.Kind.WRONG_PASSWORD: ErrorSpec(
        ApiErrorCode.incorrect_parameters, 400, "Wrong password", "The current password is wrong"
    )
}
_RENAME_ERRORS = {
    AccountError.Kind.TAKEN: ErrorSpec(
        ApiErrorCode.conflict, 409, "Conflict", "The change conflicts with existing data"
    )
}
_FRAME_ERRORS = {FrameLocked: ErrorSpec(ApiErrorCode.frame_locked, 403, "Frame locked")}
_CLAIM_ERRORS = {
    AccountError.Kind.NOT_A_GUEST: ErrorSpec(
        ApiErrorCode.conflict, 409, "Not a guest", "The account has a password already"
    ),
    AccountError.Kind.TAKEN: ErrorSpec(
        ApiErrorCode.incorrect_parameters, 400, "Email taken", "Another user signs in with this email"
    ),
}


class AuthApi(BaseApi):
    url_prefix = "/auth"

    @BaseApi.endpoint(
        "/register",
        ["POST"],
        body=RegisterBody,
        response=AuthResultDto,
        operation_id="register",
        errors=(429,),
        raises={**_REGISTRATION_ERRORS, **_PICTURE_ERRORS},
    )
    def register(self, body: RegisterBody) -> AuthResultDto:
        """Register a new user with an invite token and sign them in; too many wrong tokens pause the address."""
        _refuse_if_paused(link_throttle(), _invite_key(), "invite tokens")
        try:
            user = Accounts().register(
                body.token, body.name, body.email, body.password, body.profile_picture, body.diet()
            )
        except AccountError as e:
            if e.kind in _INVITE_GUESSES:
                link_throttle().failed(_invite_key())
            raise
        return AuthResultDto(token=_token(user), user=_me(user))

    @BaseApi.endpoint(
        "/join/<string:join_code>",
        ["GET"],
        response=JoinLookupDto,
        operation_id="lookupJoinCode",
        errors=(429,),
        raises={AccountError.Kind.UNKNOWN_JOIN_CODE: _UNKNOWN_JOIN_CODE},
    )
    def lookup_join_code(self, join_code: str) -> JoinLookupDto:
        """Look up the session a join link opens; too many wrong codes pause the address."""
        _refuse_if_paused(link_throttle(), _join_key(), "join links")
        try:
            session = Accounts().joinable_session(join_code)
        except AccountError:
            link_throttle().failed(_join_key())
            raise
        return JoinLookupDto(session_id=session.id, session_name=session.name, active=session.active)

    @BaseApi.endpoint(
        "/join",
        ["POST"],
        body=JoinBody,
        response=JoinResultDto,
        operation_id="joinAsGuest",
        errors=(409, 429),
        raises={**_JOIN_ERRORS, **_PICTURE_ERRORS},
    )
    def join(self, body: JoinBody) -> JoinResultDto:
        """Join an active session as a guest, once per id, and sign in; too many wrong codes pause the address."""
        _refuse_if_paused(link_throttle(), _join_key(), "join links")
        try:
            user, session = Accounts().join_as_guest(
                body.join_code, body.name, body.profile_picture, body.diet(), body.join_id
            )
        except AccountError as e:
            if e.kind == AccountError.Kind.UNKNOWN_JOIN_CODE:
                link_throttle().failed(_join_key())
            raise
        return JoinResultDto(token=_token(user), user=_me(user), session=SessionDto.of(session, Permissions(user)))

    @BaseApi.endpoint(
        "/claim", ["POST"], body=ClaimAccountBody, response=MeDto, operation_id="claimAccount", raises=_CLAIM_ERRORS
    )
    @require_auth
    def claim(self, body: ClaimAccountBody) -> MeDto:
        """Keep the signed-in guest's account by setting a password, so it can sign in again."""
        user = get_current_user()
        Accounts().claim(user, body.password, body.email)
        return _me(user)

    @BaseApi.endpoint(
        "/login",
        ["POST"],
        body=LoginBody,
        response=AuthResultDto,
        operation_id="login",
        errors=(429,),
        raises=_SIGN_IN_ERRORS,
    )
    def login(self, body: LoginBody) -> AuthResultDto:
        """Sign in with name or email and password; too many failures from one address pause the account there."""
        throttle, accounts = login_throttle(), Accounts()
        # Every spelling that reaches the same account counts as one, and an older account's own spelling for itself.
        key = _login_key(accounts.looked_up_as(body.name_or_email))
        _refuse_if_paused(throttle, key, "sign-ins")
        try:
            user = accounts.sign_in(body.name_or_email, body.password)
        except AccountError:
            throttle.failed(key)
            raise
        for name in accounts.sign_in_names(user):
            throttle.succeeded(_login_key(name))
        return AuthResultDto(token=_token(user), user=_me(user))

    @BaseApi.endpoint("/me", ["GET"], response=MeDto, operation_id="getMe")
    @require_auth
    def me(self) -> MeDto:
        """Get the signed-in user."""
        return _me(get_current_user())

    @BaseApi.endpoint(
        "/invite/<string:token>",
        ["GET"],
        response=InviteLookupDto,
        operation_id="lookupInvite",
        errors=(429,),
        raises=_INVITE_ERRORS,
    )
    def get_invite(self, token: str) -> InviteLookupDto:
        """Look up an unused invite for the registration page; too many wrong tokens pause the address."""
        _refuse_if_paused(link_throttle(), _invite_key(), "invite tokens")
        try:
            invite = Accounts().usable_invite(token)
        except AccountError:
            link_throttle().failed(_invite_key())
            raise
        return InviteLookupDto.model_validate(invite)

    @BaseApi.endpoint(
        "/me",
        ["PATCH"],
        body=UpdateMeBody,
        response=MeDto,
        operation_id="updateMe",
        raises={**_FRAME_ERRORS, **_PICTURE_ERRORS, **_RENAME_ERRORS},
    )
    @require_auth
    def update_me(self, body: UpdateMeBody) -> MeDto:
        """Change the signed-in user's name, diet, language, picture or card frame."""
        user = get_current_user()
        Accounts().update_profile(user, body.model_dump(include=body.model_fields_set))
        return _me(user)

    @BaseApi.endpoint("/me/frames", ["GET"], response=list[FrameOptionDto], operation_id="listCardFrames")
    @require_auth
    def list_card_frames(self) -> list[FrameOptionDto]:
        """Every card frame option and what it takes the signed-in user to wear it."""
        return [FrameOptionDto.of(option) for option in CardFrames().options(get_current_user())]

    @BaseApi.endpoint(
        "/password",
        ["POST"],
        body=ChangePasswordBody,
        response=TokenDto,
        operation_id="changePassword",
        raises=_PASSWORD_ERRORS,
    )
    @require_auth
    def change_password(self, body: ChangePasswordBody) -> TokenDto:
        """Change the signed-in user's password; every other device is signed out, this one gets a new token."""
        user = get_current_user()
        Accounts().change_password(user, body.current_password, body.new_password)
        return TokenDto(token=_token(user))

    @BaseApi.endpoint("/refresh", ["POST"], response=TokenDto, operation_id="refreshToken")
    @require_auth
    def refresh(self) -> TokenDto:
        """Issue a new token for the signed-in user."""
        return TokenDto(token=_token(get_current_user()))
