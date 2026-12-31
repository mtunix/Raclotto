import base64
import binascii
from datetime import date
from typing import Annotated, Any, Literal, TypeIs, get_args

from pydantic import AfterValidator, StringConstraints, model_validator

from back.src.dto.achievement import AchievementDto
from back.src.dto.base import Name, RequestDto, ResponseDto, omittable
from back.src.dto.level import LevelDto
from back.src.dto.profile_picture import picture_url
from back.src.entity.achievement import AchievementKey
from back.src.entity.level import Level
from back.src.entity.user import User
from back.src.interactor.card_frames import (
    BORDER_EFFECTS,
    BORDER_STYLES,
    DEFAULT_BORDER_EFFECT,
    DEFAULT_BORDER_STYLE,
    BorderEffect,
    BorderStyle,
    BorderTexture,
    FrameOption,
    FrameSlot,
    Season,
    shown_texture,
)
from back.src.interactor.diet import CATEGORIES, SUBSTANCES
from back.src.interactor.levels import LevelProgress

# The languages the frontend ships translations for.
Language = Literal["de", "en"]

LANGUAGES: tuple[str, ...] = get_args(Language)

DEFAULT_COLOR = "#b45309"
DEFAULT_LANGUAGE: Language = "de"

MAX_PICTURE_BYTES = 2 * 1024 * 1024

Color = Annotated[str, StringConstraints(pattern=r"^#[0-9a-fA-F]{6}$")]


def _within_picture_limit(picture: str) -> str:
    try:
        decoded = base64.b64decode(picture.partition(",")[2], validate=True)
    except binascii.Error as e:
        raise ValueError(f"The picture is not valid base64: {e}") from e
    if len(decoded) > MAX_PICTURE_BYTES:
        raise ValueError(f"The picture may be at most {MAX_PICTURE_BYTES} bytes")
    return picture


# A picture a user uploads; the ones the server generates are stored without passing through it.
UploadedPicture = Annotated[
    str,
    StringConstraints(pattern=r"^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$"),
    AfterValidator(_within_picture_limit),
]


def _is_language(value: str) -> TypeIs[Language]:
    return value in LANGUAGES


def language_of(user: User) -> Language:
    return user.language if _is_language(user.language) else DEFAULT_LANGUAGE


class _UserCard(ResponseDto):
    """Name, avatar and card decoration: what anyone may see of a user."""

    id: int
    name: str
    color: str
    # Its address (`picture_url`), never the picture itself.
    profile_picture: str | None
    border_style: BorderStyle
    # Null: the accent strip in the user's color; a seasonal texture is null out of its season.
    border_texture: BorderTexture | None
    border_effect: BorderEffect


def _card(user: User) -> dict[str, Any]:
    # Rows store styles that are no longer offered (the removed 3D borders); they fall back
    # to the defaults instead of failing the response.
    return {
        "id": user.id,
        "name": user.name,
        "color": user.color or DEFAULT_COLOR,
        "profile_picture": picture_url(user.picture_key),
        "border_style": user.border_style if user.border_style in BORDER_STYLES else DEFAULT_BORDER_STYLE,
        "border_texture": shown_texture(user.border_texture, date.today()),
        "border_effect": user.border_effect if user.border_effect in BORDER_EFFECTS else DEFAULT_BORDER_EFFECT,
    }


def _level(level: Level | None) -> LevelDto | None:
    return LevelDto.model_validate(level) if level is not None else None


def _progress(user: User, progress: LevelProgress) -> dict[str, Any]:
    return {
        "experience_points": user.experience_points,
        "level": _level(progress.level),
        "next_level": _level(progress.next_level),
    }


class UserSummaryDto(_UserCard):
    """A user as shown next to their content: name, avatar and card decoration."""

    @classmethod
    def of(cls, user: User) -> UserSummaryDto:
        return cls(**_card(user))


class UserAccountDto(_UserCard):
    """A user as admins see them to grant or revoke admin."""

    is_admin: bool

    @classmethod
    def of(cls, user: User) -> UserAccountDto:
        return cls(**_card(user), is_admin=user.is_admin)


class UserProfileDto(_UserCard):
    """Any user's profile page; their email, diet and language stay private."""

    experience_points: int
    # Null only while no levels exist.
    level: LevelDto | None
    # Null at the highest level.
    next_level: LevelDto | None
    achievements: list[AchievementDto]

    @classmethod
    def of(cls, user: User, progress: LevelProgress) -> UserProfileDto:
        return cls(
            **_card(user),
            **_progress(user, progress),
            achievements=[AchievementDto.model_validate(a) for a in user.achievements],
        )


class MeDto(_UserCard):
    """The signed-in user, including what only they see."""

    # Null for accounts created without one (the seeded admin has one).
    email: str | None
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
    language: Language
    # Admins may change any session and pan, and the global settings.
    is_admin: bool
    # Signed in through a session's join link, without a password yet; setting one keeps the account.
    is_guest: bool
    # Every rolled pan gets the session's ingredient of the hour, where the diet allows it.
    add_ingredient_of_the_hour: bool
    # Tell them once that the app has learned allergens they count as tolerating.
    allergen_notice_due: bool
    experience_points: int
    # Null only while no levels exist.
    level: LevelDto | None
    # Null at the highest level.
    next_level: LevelDto | None

    @classmethod
    def of(cls, user: User, progress: LevelProgress) -> MeDto:
        return cls(
            **_card(user),
            **_progress(user, progress),
            email=user.email,
            meat=user.meat,
            vegetarian=user.vegetarian,
            vegan=user.vegan,
            fish=user.fish,
            histamine=user.histamine,
            fructose=user.fructose,
            lactose=user.lactose,
            gluten=user.gluten,
            nuts=user.nuts,
            egg=user.egg,
            shellfish=user.shellfish,
            language=language_of(user),
            is_admin=user.is_admin,
            is_guest=user.password is None,
            add_ingredient_of_the_hour=user.add_ingredient_of_the_hour,
            allergen_notice_due=user.allergen_notice_due,
        )


class DietBody(RequestDto):
    """What a user eats and which allergens they tolerate; an omitted flag is left as it is."""

    meat: bool = omittable()
    vegetarian: bool = omittable()
    vegan: bool = omittable()
    fish: bool = omittable()
    histamine: bool = omittable()
    fructose: bool = omittable()
    lactose: bool = omittable()
    gluten: bool = omittable()
    nuts: bool = omittable()
    egg: bool = omittable()
    shellfish: bool = omittable()

    def diet(self) -> dict[str, Any]:
        """The flags given."""
        return self.model_dump(include=self.model_fields_set & {*CATEGORIES, *SUBSTANCES})


class UpdateMeBody(DietBody):
    """Omitted fields are left unchanged; null is only a value where the type says so."""

    name: Name = omittable()
    # Null shows the default color.
    color: Color | None = None
    language: Language = omittable()
    # Null removes the picture.
    profile_picture: UploadedPicture | None = None
    border_style: BorderStyle = omittable()
    # Null takes the texture off. A locked style, texture or effect is refused with 403 `frame_locked`.
    border_texture: BorderTexture | None = None
    border_effect: BorderEffect = omittable()
    add_ingredient_of_the_hour: bool = omittable()
    # They know. Not derived from a changed diet: a page from before the update never named the new allergens.
    allergen_notice_due: Literal[False] = omittable()

    @model_validator(mode="after")
    def _changes_something(self) -> UpdateMeBody:
        if not self.model_fields_set:
            raise ValueError("Give at least one field to change")
        return self


class FrameOptionDto(ResponseDto):
    """One option of a card frame's slot, and what it takes to wear it; all three null: anyone may."""

    slot: FrameSlot
    value: BorderStyle | BorderTexture | BorderEffect
    # Whether the signed-in user may wear it now.
    unlocked: bool
    # Reaching this level unlocks it.
    level: LevelDto | None
    # Holding this achievement unlocks it.
    achievement: AchievementKey | None
    # Anyone may wear it, but only in this season.
    season: Season | None

    @classmethod
    def of(cls, option: FrameOption) -> FrameOptionDto:
        return cls(
            slot=option.slot,
            value=option.value,  # type: ignore[arg-type]  # the catalog's values are the literals'
            unlocked=option.unlocked,
            level=_level(option.level),
            achievement=option.achievement,
            season=option.season,
        )


class UpdateUserBody(RequestDto):
    """What an admin changes on another user's account."""

    is_admin: bool
