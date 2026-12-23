from pydantic import Field

from back.src.dto.base import RequestDto, ResponseDto, Timestamp
from back.src.dto.level import LevelDto
from back.src.entity.profile_picture_history import ProfilePictureHistory

PICTURES_PATH = "/api/pictures"


def picture_url(key: str | None) -> str | None:
    """Where a browser loads the picture, without signing in; it never changes."""
    return f"{PICTURES_PATH}/{key}" if key is not None else None


class ProfilePictureDto(ResponseDto):
    """An entry of a user's picture history; the newest is the picture they show."""

    id: int
    # Its address; null where the user removed their picture.
    profile_picture: str | None
    # The user's level when the picture was saved, or the level it was generated for.
    level_id: int | None
    level: LevelDto | None
    created_at: Timestamp
    # The picture the next generation starts from; at most one per user.
    is_candidate: bool

    @classmethod
    def of(cls, entry: ProfilePictureHistory) -> ProfilePictureDto:
        return cls(
            id=entry.id,
            profile_picture=picture_url(entry.key),
            level_id=entry.level_id,
            level=LevelDto.model_validate(entry.level) if entry.level is not None else None,
            created_at=entry.created_at,
            is_candidate=entry.is_candidate,
        )


class GeneratedPictureDto(ResponseDto):
    """A generated picture, saved as the user's newest profile picture."""

    # Its picture history entry.
    id: int
    image_base64: str
    mime_type: str
    level_id: int | None
    created_at: Timestamp


class ImageGenerationDto(ResponseDto):
    """Whether the server can generate pictures; without an image model it answers generation with a 503."""

    available: bool


class GenerateImageBody(RequestDto):
    prompt: str = Field(min_length=1)


class GenerateProfilePictureBody(RequestDto):
    # The level to show in the picture; missing or null: the user's current level.
    level_id: int | None = None
