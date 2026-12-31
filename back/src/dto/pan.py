import base64
import binascii
from collections.abc import Mapping, Sequence
from typing import Annotated

from pydantic import AfterValidator, Field, StringConstraints, field_validator

from back.src.dto.achievement import AchievementDto
from back.src.dto.base import Name, OptionalName, RequestDto, RequestId, ResponseDto, Timestamp
from back.src.dto.event import EventDto
from back.src.dto.ingredient import IngredientDto
from back.src.dto.level import LevelDto
from back.src.dto.preparation_type import PrepTypeDto
from back.src.dto.profile_picture import picture_url
from back.src.dto.rating import RatingDto
from back.src.dto.user import UserSummaryDto
from back.src.entity.level import Level
from back.src.entity.pan import Pan
from back.src.entity.user import User
from back.src.interactor.levels import Reward
from back.src.interactor.pan_highlights import PanHighlight, PanHighlights
from back.src.interactor.pan_history import FilterOptions, IngredientCountRange, PanSort, SortDirection
from back.src.interactor.pan_photos import MAX_PHOTO_BYTES
from back.src.interactor.pan_roll import RollOutcome
from back.src.interactor.permissions import Permissions
from back.src.interactor.rounds import MAX_ROUND, Round, Skipped


class PanDto(ResponseDto):
    id: int
    # Null for pans the old API renamed to null; new and renamed ones always have one.
    name: str | None
    user_id: int
    session_id: int
    # The place it was rolled in.
    session_name: str
    # A closed session's pan takes no change but the removal of its photo.
    session_active: bool
    # Whether the viewer may, if it has one: its author or whoever manages the session, also a closed one.
    may_remove_photo: bool
    timestamp: Timestamp
    preparation_type_id: int | None
    preparation_type: PrepTypeDto | None
    cheese_level: int | None
    rolled_preparation_type: bool
    rolled_cheese: bool
    # Asked for cheese, and a strike kept it off.
    cheese_on_strike: bool
    # Rolled with the session's ingredient of the hour in it, for bonus XP.
    ingredient_of_the_hour: bool
    # Average of `ratings`, 0 when there are none.
    rating: float
    ratings: list[RatingDto]
    ingredients: list[IngredientDto]
    # Null only when the author's user row is gone.
    author: UserSummaryDto | None
    # What makes it stand out, in a fixed order (`PanHighlights`).
    highlights: list[PanHighlight]
    # The level this roll took its author to; null if none, or if rolled before that was recorded.
    reached_level: LevelDto | None
    # The address of its photo, a JPEG; null without one.
    photo: str | None

    @classmethod
    def of(cls, pan: Pan, author: User | None, viewer: Permissions) -> PanDto:
        return cls.many([pan], {pan.user_id: author} if author is not None else {}, viewer)[0]

    @classmethod
    def many(cls, pans: Sequence[Pan], authors: Mapping[int, User], viewer: Permissions) -> list[PanDto]:
        """The pans in order, by their authors' ids; their highlights in one query."""
        highlights = PanHighlights().of(pans)
        return [cls._of(pan, authors.get(pan.user_id), highlights[pan.id], viewer) for pan in pans]

    @classmethod
    def _of(cls, pan: Pan, author: User | None, highlights: list[PanHighlight], viewer: Permissions) -> PanDto:
        return cls(
            id=pan.id,
            name=pan.name,
            user_id=pan.user_id,
            session_id=pan.session_id,
            session_name=pan.session.name,
            session_active=pan.session.active,
            may_remove_photo=viewer.may_remove_photo(pan),
            photo=picture_url(pan.photo_key),
            timestamp=pan.timestamp,
            preparation_type_id=pan.preparation_type_id,
            preparation_type=PrepTypeDto.model_validate(pan.preparation_type) if pan.preparation_type else None,
            cheese_level=pan.cheese_level,
            rolled_preparation_type=pan.rolled_preparation_type,
            rolled_cheese=pan.rolled_cheese,
            cheese_on_strike=pan.cheese_on_strike,
            ingredient_of_the_hour=pan.ingredient_of_the_hour,
            rating=pan.rating,
            ratings=[RatingDto.model_validate(rating) for rating in pan.ratings],
            ingredients=[IngredientDto.model_validate(ingredient) for ingredient in pan.ingredients],
            author=UserSummaryDto.of(author) if author is not None else None,
            highlights=highlights,
            reached_level=_level(pan.reached_level),
        )


class PanPageDto(ResponseDto):
    items: list[PanDto]
    total: int
    # Null when the request asked for all pans.
    limit: int | None
    offset: int
    has_more: bool


def _level(level: Level | None) -> LevelDto | None:
    return LevelDto.model_validate(level) if level is not None else None


class RewardDto(ResponseDto):
    xp_gained: int
    xp_before: int
    xp_after: int
    previous_level: LevelDto | None
    level: LevelDto | None
    next_level: LevelDto | None
    leveled_up: bool

    @classmethod
    def of(cls, reward: Reward) -> RewardDto:
        return cls(
            xp_gained=reward.xp_gained,
            xp_before=reward.xp_before,
            xp_after=reward.xp_after,
            previous_level=_level(reward.previous_level),
            level=_level(reward.level),
            next_level=_level(reward.next_level),
            leveled_up=reward.leveled_up,
        )


class RollOutcomeDto(ResponseDto):
    """The rolled pan and everything the roll caused for the roller."""

    pan: PanDto
    reward: RewardDto
    achievements: list[AchievementDto]
    events: list[EventDto]

    @classmethod
    def of(cls, outcome: RollOutcome, roller: User) -> RollOutcomeDto:
        return cls(
            pan=PanDto.of(outcome.pan, roller, Permissions(roller)),
            reward=RewardDto.of(outcome.reward),
            achievements=[AchievementDto.model_validate(a) for a in outcome.achievements],
            events=[EventDto.of(e) for e in outcome.events],
        )


class SkippedDto(ResponseDto):
    """Somebody who got no pan in a round; only whoever rolled it hears of them, as it is about their diet."""

    user: UserSummaryDto
    # Ingredients they could get once somebody checks them for allergens; 0: nothing suits them.
    unchecked: int

    @classmethod
    def of(cls, skipped: Skipped) -> SkippedDto:
        return cls(user=UserSummaryDto.of(skipped.user), unchecked=skipped.unchecked)


class RoundDto(ResponseDto):
    # In the order they were rolled.
    pans: list[PanDto]
    skipped: list[SkippedDto]

    @classmethod
    def of(cls, round_: Round, eaters: Mapping[int, User], viewer: Permissions) -> RoundDto:
        return cls(
            pans=PanDto.many([outcome.pan for outcome in round_.outcomes], eaters, viewer),
            skipped=[SkippedDto.of(skipped) for skipped in round_.skipped],
        )


class EarlierRoundDto(ResponseDto):
    """What became of a round whose answer got lost."""

    rolled: bool
    # Who got a pan; nothing says who didn't.
    user_ids: list[int]


class RollQuery(RequestDto):
    session_key: str = Field(min_length=1)


class RoundQuery(RollQuery):
    round_id: RequestId


class RollOnceBody(RequestDto):
    # Asked for again with it, the roll answers with the pan it rolled; missing on pages from before.
    roll_id: RequestId | None = None


class ClassicRollBody(RequestDto):
    num_fill: int = Field(default=3, ge=0)
    num_sauce: int = Field(default=2, ge=0)
    preparation_type_id: int | None = None
    roll_prep_type: bool = False
    roll_cheese: bool = False


class RollPanBody(ClassicRollBody, RollOnceBody):
    pass


class RollRoundBody(ClassicRollBody):
    """One pan of this kind for each of these members of the session."""

    # The same when it asks again because the answer got lost: 409 `round_already_rolled`.
    round_id: RequestId
    user_ids: list[int] = Field(min_length=1, max_length=MAX_ROUND)

    @field_validator("user_ids")
    @classmethod
    def _each_once(cls, user_ids: list[int]) -> list[int]:
        if len(set(user_ids)) < len(user_ids):
            raise ValueError("A round has one pan for each person")
        return user_ids


class RollBanditPanBody(RollOnceBody):
    total_columns: int = Field(ge=1)
    roll_prep_type: bool = False
    roll_cheese: bool = False


class CreatePanBody(RollOnceBody):
    """A hand-picked pan; ingredients outside the session are ignored."""

    ingredients: list[int] = Field(min_length=1)
    # Empty or missing: a random name.
    name: OptionalName | None = None


class ListPansQuery(RequestDto):
    session_key: str | None = Field(default=None, min_length=1)
    # Each list filter repeats its key, matches a pan by any of its values, and is skipped when empty.
    user_id: list[int] = Field(default_factory=list)
    # A pan's average rating rounded half up to one decimal; 0 is unrated.
    rating: list[float] = Field(default_factory=list)
    ingredient_count: list[IngredientCountRange] = Field(default_factory=list)
    # Ties go to the newer pan.
    sort: PanSort = "time"
    direction: SortDirection = "desc"
    # Missing: every matching pan.
    limit: int | None = Field(default=None, ge=1)
    offset: int = Field(default=0, ge=0)


class PanFilterOptionsDto(ResponseDto):
    """The values a session's pans offer to filter its history by."""

    users: list[UserSummaryDto]
    # Rounded to one decimal, best first; unrated pans offer none.
    ratings: list[float]
    ingredient_counts: list[IngredientCountRange]

    @classmethod
    def of(cls, options: FilterOptions) -> PanFilterOptionsDto:
        return cls(
            users=[UserSummaryDto.of(user) for user in options.authors],
            ratings=options.ratings,
            ingredient_counts=options.ingredient_counts,
        )


class UpdatePanBody(RequestDto):
    name: Name


_PHOTO_PREFIX = "data:image/jpeg;base64,"


def _is_base64(photo: str) -> str:
    try:
        base64.b64decode(photo.removeprefix(_PHOTO_PREFIX), validate=True)
    except binascii.Error as e:
        raise ValueError(f"The photo is not valid base64: {e}") from e
    return photo


class PutPanPhotoBody(RequestDto):
    # A JPEG as a data URL. Its metadata isn't kept.
    photo: Annotated[
        str,
        StringConstraints(
            pattern=rf"^{_PHOTO_PREFIX}[A-Za-z0-9+/]+={{0,2}}$",
            max_length=len(_PHOTO_PREFIX) + (MAX_PHOTO_BYTES + 2) // 3 * 4,
        ),
        AfterValidator(_is_base64),
    ]

    @property
    def content(self) -> bytes:
        return base64.b64decode(self.photo.removeprefix(_PHOTO_PREFIX))
