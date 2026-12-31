"""Base classes for the request and response DTOs, and the error body every endpoint shares."""

from datetime import datetime
from enum import StrEnum
from typing import Annotated, Any

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    ValidatorFunctionWrapHandler,
    WrapValidator,
)

from back.src.interactor.names import clean_name

MAX_NAME_LENGTH = 100

# Made up by the client and the same when it asks again because the answer got lost (ADR 0021).
RequestId = Annotated[str, StringConstraints(min_length=16, max_length=64)]


def _cleaned(value: Any, limits: ValidatorFunctionWrapHandler) -> str:
    # The limits hold before, so that nobody has megabytes cleaned, and after: some characters become two.
    return str(limits(clean_name(limits(value))))


# A name a user gives a user, session, pan, ingredient or preparation type, cleaned (`clean_name`). Only requests
# are held to it: responses return whatever is stored, older and longer names included.
Name = Annotated[str, StringConstraints(min_length=1, max_length=MAX_NAME_LENGTH), WrapValidator(_cleaned)]
# A name that may be empty, also once cleaned.
OptionalName = Annotated[str, StringConstraints(max_length=MAX_NAME_LENGTH), WrapValidator(_cleaned)]

# When something happened, in a response: stored times are naive in the server's zone (`driver/clock.py`).
Timestamp = Annotated[datetime, AfterValidator(datetime.astimezone)]


class ResponseDto(BaseModel):
    """Shape of a response; build it from an entity with `model_validate(entity)`."""

    # Defaulted fields are always present on the wire, so the client types make them required.
    model_config = ConfigDict(from_attributes=True, json_schema_serialization_defaults_required=True)


class RequestDto(BaseModel):
    """Shape of a request body or query string; unknown fields are rejected."""

    model_config = ConfigDict(extra="forbid")


def omittable(**constraints: Any) -> Any:
    """Default of a PATCH field that may be left out but never set to null: `Field(default=None, ...)`.

    Typed Any so the field keeps its non-null type; read the field only when it is in `model_fields_set`.
    """
    return Field(default=None, **constraints)


class ApiErrorCode(StrEnum):
    """What went wrong, for clients to tell errors apart; the frontend translates each one."""

    missing_required_body_field = "api_error_code.missing_required_body_field"
    endpoint_not_found = "api_error_code.endpoint_not_found"
    resource_not_found = "api_error_code.resource_not_found"
    unknown_url_arg = "api_error_code.unknown_url_arg"
    incorrect_header = "api_error_code.incorrect_header"
    incorrect_parameters = "api_error_code.incorrect_parameters"
    incorrect_type = "api_error_code.incorrect_type"
    undo_forbidden = "api_error_code.undo_forbidden"
    invalid_token = "api_error_code.invalid_token"
    forbidden = "api_error_code.forbidden"
    conflict = "api_error_code.conflict"
    session_closed = "api_error_code.session_closed"
    ingredient_changed = "api_error_code.ingredient_changed"
    duplicate_ingredient = "api_error_code.duplicate_ingredient"
    allergens_unchecked = "api_error_code.allergens_unchecked"
    all_left_out = "api_error_code.all_left_out"
    not_tolerated = "api_error_code.not_tolerated"
    nobody_served = "api_error_code.nobody_served"
    round_unchecked = "api_error_code.round_unchecked"
    round_already_rolled = "api_error_code.round_already_rolled"
    guest_known = "api_error_code.guest_known"
    bingo_too_few_labels = "api_error_code.bingo_too_few_labels"
    bingo_already_started = "api_error_code.bingo_already_started"
    pairing_code_unknown = "api_error_code.pairing_code_unknown"
    party_conflict = "api_error_code.party_conflict"
    not_in_party = "api_error_code.not_in_party"
    frame_locked = "api_error_code.frame_locked"
    too_many_requests = "api_error_code.too_many_requests"
    request_too_large = "api_error_code.request_too_large"
    picture_unreadable = "api_error_code.picture_unreadable"
    image_generation_unavailable = "api_error_code.image_generation_unavailable"
    image_generation_failed = "api_error_code.image_generation_failed"
    internal_error = "api_error_code.internal_error"


class ApiErrorSourceDto(ResponseDto):
    pointer: str


class RefusedIngredientsDto(ResponseDto):
    """Names of the ingredients an error is about, by why they were refused."""

    not_tolerated: list[str]
    unchecked: list[str]


class ApiErrorDto(ResponseDto):
    id_: str
    status: int
    code: ApiErrorCode
    # English, for logs and API users; the frontend shows its translation of `code` instead.
    title: str | None
    detail: str | None
    source: ApiErrorSourceDto | None
    # Only with `not_tolerated`.
    refused: RefusedIngredientsDto | None


class ErrorResponseDto(ResponseDto):
    errors: list[ApiErrorDto]
