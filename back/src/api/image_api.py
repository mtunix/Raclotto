import logging
from collections.abc import Iterator
from contextlib import contextmanager
from math import ceil

from back.src.api.base_api import ApiError, ApiErrorCode, BaseApi, ErrorSpec, found
from back.src.api.guard import guarded, permissions
from back.src.auth.middleware import get_current_user, require_auth
from back.src.auth.throttle import generation_limit
from back.src.dto.profile_picture import (
    GeneratedPictureDto,
    GenerateImageBody,
    GenerateProfilePictureBody,
    ImageGenerationDto,
    ProfilePictureDto,
)
from back.src.entity.profile_picture_history import ProfilePictureHistory
from back.src.entity.user import User
from back.src.interactor.profile_pictures import MIME_TYPE, PictureError, ProfilePictures, base64_of
from back.src.repository.profile_picture_history_repository import ProfilePictureHistoryRepository
from back.src.repository.user_repository import UserRepository

logger = logging.getLogger(__name__)


_UNAVAILABLE = ErrorSpec(ApiErrorCode.image_generation_unavailable, 503, "Image generation unavailable")
_PROMPT_ERRORS = {
    PictureError.UNAVAILABLE: _UNAVAILABLE,
    PictureError.NO_IMAGE: ErrorSpec(ApiErrorCode.image_generation_failed, 500, "No image generated"),
}
# The generator's exception is logged; its text stays out of the response.
_PROMPT_FAILED = ErrorSpec(
    ApiErrorCode.image_generation_failed, 500, "Image generation failed", "Image generation failed. Please try again."
)
_NOT_REACHED = ErrorSpec(ApiErrorCode.forbidden, 403, "Forbidden")
_LEVEL_FAILED = ErrorSpec(
    ApiErrorCode.image_generation_failed,
    500,
    "Profile picture generation failed",
    "Failed to generate profile picture. Please try again.",
)
_CANDIDATE_ERRORS = {
    PictureError.NOT_FOUND: ErrorSpec(ApiErrorCode.resource_not_found, 404, "Picture not found"),
    PictureError.NOT_YOURS: ErrorSpec(ApiErrorCode.forbidden, 403, "Forbidden"),
}


@contextmanager
def _generation(user: User) -> Iterator[None]:
    """One generation by ``user``: refused for a guest and past their limit, counted only if it succeeds."""
    with guarded():
        permissions().generate_picture()
    limit = generation_limit()
    key = str(user.id)
    wait = limit.take(key)
    if wait is not None:
        raise ApiError(
            ApiErrorCode.too_many_requests,
            status=429,
            title="Too many pictures",
            detail=f"Too many pictures generated; try again in {ceil(wait.total_seconds() / 60)} minutes",
        )
    try:
        yield
    except BaseException:
        limit.give_back(key)
        raise


def _generated(entry: ProfilePictureHistory) -> GeneratedPictureDto:
    return GeneratedPictureDto(
        id=entry.id,
        image_base64=base64_of(entry.profile_picture or ""),
        mime_type=MIME_TYPE,
        level_id=entry.level_id,
        created_at=entry.created_at,
    )


class ImageApi(BaseApi):
    url_prefix = "/images"

    def __init__(self) -> None:
        super().__init__()
        self.pictures = ProfilePictures()
        # Asked here so a missing key is logged at startup.
        _ = self.pictures.available

    @BaseApi.endpoint("/generation", ["GET"], response=ImageGenerationDto, operation_id="getImageGeneration")
    @require_auth
    def get_image_generation(self) -> ImageGenerationDto:
        """Whether the signed-in user can generate pictures, so clients offer generation only then."""
        return ImageGenerationDto(available=self.pictures.available and permissions().may_generate_picture())

    @BaseApi.endpoint(
        "/profile-picture-history/<int:user_id>",
        ["GET"],
        response=list[ProfilePictureDto],
        operation_id="getProfilePictureHistory",
        errors=(404,),
    )
    @require_auth
    def get_profile_picture_history(self, user_id: int) -> list[ProfilePictureDto]:
        """List any user's profile pictures, newest first."""
        found(UserRepository().by_id(user_id), "User")
        history = ProfilePictureHistoryRepository().by_user_id(user_id)
        return [ProfilePictureDto.model_validate(entry) for entry in history]

    @BaseApi.endpoint(
        "/generate-banana",
        ["POST"],
        body=GenerateImageBody,
        response=GeneratedPictureDto,
        operation_id="generateImage",
        errors=(403, 429, 500, 503),
    )
    @require_auth
    def generate_banana_image(self, body: GenerateImageBody) -> GeneratedPictureDto:
        """Generate an image from a prompt and save it as the signed-in user's profile picture; not for guests."""
        user = get_current_user()
        with _generation(user):
            try:
                picture = self.pictures.generate_from_prompt(user, body.prompt)
            except PictureError as e:
                raise _PROMPT_ERRORS.get(e.kind, _PROMPT_FAILED).error(e.detail) from e
        return _generated(picture)

    @BaseApi.endpoint(
        "/generate-profile-picture",
        ["POST"],
        body=GenerateProfilePictureBody,
        response=GeneratedPictureDto,
        operation_id="generateProfilePicture",
        errors=(403, 429, 500, 503),
    )
    @require_auth
    def generate_profile_picture(self, body: GenerateProfilePictureBody) -> GeneratedPictureDto:
        """Generate the signed-in user's next profile picture from their candidate picture and a level they reached."""
        user = get_current_user()
        with _generation(user):
            try:
                picture = self.pictures.generate_for_level(user, body.level_id)
            except PictureError as e:
                if e.kind == PictureError.UNAVAILABLE:
                    raise _UNAVAILABLE.error(e.detail) from e
                if e.kind == PictureError.NOT_REACHED:
                    raise _NOT_REACHED.error(e.detail) from e
                logger.error("Profile picture generation failed: %s", e.detail)
                raise _LEVEL_FAILED.error() from e
        return _generated(picture)

    @BaseApi.endpoint(
        "/set-candidate-picture/<int:picture_id>",
        ["POST"],
        status=204,
        operation_id="setCandidatePicture",
        errors=(403, 404),
    )
    @require_auth
    def set_candidate_picture(self, picture_id: int) -> None:
        """Make one of the signed-in user's pictures the one the next generation starts from."""
        try:
            self.pictures.choose_candidate(get_current_user(), picture_id)
        except PictureError as e:
            raise _CANDIDATE_ERRORS[e.kind].error(e.detail) from e
