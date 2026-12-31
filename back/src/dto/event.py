from collections.abc import Mapping
from datetime import timedelta
from enum import StrEnum
from typing import Annotated, Any, Literal, get_args

from pydantic import Field, RootModel, model_validator

from back.src.dto.base import RequestDto, ResponseDto, Timestamp, omittable
from back.src.dto.ingredient import IngredientForUserDto
from back.src.entity.event import Event
from back.src.interactor.diet import Diet
from back.src.interactor.event_data import (
    AllergenAddedData,
    BingoData,
    CheerData,
    CheeseStrikeData,
    GoldenPanData,
    IngredientOfTheHourData,
    PanSwapData,
    RoundData,
    SauceRouletteData,
    TwinPanData,
    read,
)
from back.src.interactor.events import MAX_FREQUENCY_MINUTES, ends_at
from back.src.interactor.ingredient_of_the_hour import Pick
from back.src.interactor.levels import INGREDIENT_OF_THE_HOUR_BONUS


class EventType(StrEnum):
    """The types the backend evaluates; only these can be configured, and the frontend translates each.

    Configs answer with any stored type, since the old API saved them for any.
    """

    pan_swap = "pan_swap"
    ingredient_of_the_hour = "ingredient_of_the_hour"
    twin_pan = "twin_pan"
    golden_pan = "golden_pan"
    cheese_strike = "cheese_strike"
    sauce_roulette = "sauce_roulette"


class SharedEventType(StrEnum):
    """The types a party shares across its places, and so has configs of its own for (``SHARED_EVENT_TYPES``)."""

    ingredient_of_the_hour = EventType.ingredient_of_the_hour.value
    twin_pan = EventType.twin_pan.value


# Minutes a config sets between two events; stored ones may be older than the limits.
Frequency = Annotated[int, Field(ge=0, le=MAX_FREQUENCY_MINUTES)]


class _EventDto(ResponseDto):
    """``data`` is what the type says about it (`interactor/event_data.py`); null if what is stored doesn't fit."""

    id: int
    session_id: int
    created_at: Timestamp
    # When a trade can't be made any more, a strike is over or something is no news; null if no clock ends it.
    ends_at: Timestamp | None


class PanSwapEventDto(_EventDto):
    event_type: Literal["pan_swap"]
    data: PanSwapData | None


class IngredientOfTheHourEventDto(_EventDto):
    event_type: Literal["ingredient_of_the_hour"]
    data: IngredientOfTheHourData | None


class TwinPanEventDto(_EventDto):
    event_type: Literal["twin_pan"]
    data: TwinPanData | None


class GoldenPanEventDto(_EventDto):
    event_type: Literal["golden_pan"]
    data: GoldenPanData | None


class CheeseStrikeEventDto(_EventDto):
    event_type: Literal["cheese_strike"]
    data: CheeseStrikeData | None


class SauceRouletteEventDto(_EventDto):
    event_type: Literal["sauce_roulette"]
    data: SauceRouletteData | None


class RoundEventDto(_EventDto):
    """A round somebody rolled; no `EventType`, since nothing configures it."""

    event_type: Literal["round"]
    data: RoundData | None


class BingoEventDto(_EventDto):
    """Who won the session's bingo game with one pan; no `EventType` either."""

    event_type: Literal["bingo"]
    data: BingoData | None


class CheerEventDto(_EventDto):
    """A greeting from another table of the party (ADR 0030); no `EventType` either."""

    event_type: Literal["cheer"]
    data: CheerData | None


class AllergenAddedEventDto(_EventDto):
    """A warning only its reader gets (ADR 0019); no `EventType` either."""

    event_type: Literal["allergen_added"]
    data: AllergenAddedData | None


class UnknownEventDto(_EventDto):
    """A stored event of a type nothing announces any more."""

    event_type: Literal["unknown"]
    data: None


_AnyEventDto = (
    PanSwapEventDto
    | IngredientOfTheHourEventDto
    | TwinPanEventDto
    | GoldenPanEventDto
    | CheeseStrikeEventDto
    | SauceRouletteEventDto
    | RoundEventDto
    | BingoEventDto
    | CheerEventDto
    | AllergenAddedEventDto
    | UnknownEventDto
)


def _of_field(variant: type[_EventDto], name: str) -> Any:
    return get_args(variant.model_fields[name].annotation)[0]


# The shape of each type's data, as the variants above declare it.
_SHAPES: Mapping[str, type[Any]] = {
    _of_field(variant, "event_type"): _of_field(variant, "data")
    for variant in get_args(_AnyEventDto)
    if variant is not UnknownEventDto
}


class EventDto(RootModel[Annotated[_AnyEventDto, Field(discriminator="event_type")]]):
    """A session event, one variant for each type."""

    @classmethod
    def of(cls, event: Event) -> EventDto:
        shape = _SHAPES.get(event.event_type)
        return cls.model_validate(
            {
                "id": event.id,
                "session_id": event.session_id,
                "created_at": event.created_at,
                "ends_at": ends_at(event),
                "event_type": event.event_type if shape is not None else "unknown",
                "data": read(event, shape) if shape is not None else None,
            }
        )


class EventTypeDto(ResponseDto):
    event_type: EventType
    # The least time between two in a session, unless a config sets a frequency.
    pause_minutes: int

    @classmethod
    def of(cls, event_type: str, pause: timedelta) -> EventTypeDto:
        return cls(event_type=EventType(event_type), pause_minutes=int(pause / timedelta(minutes=1)))


class EventConfigDto(ResponseDto):
    id: int
    event_type: str
    # Null for the global config every session without its own falls back to, and for a party's.
    session_id: int | None
    # A party's own config of a shared type, which overrides its sessions' and the global one.
    party_id: int | None
    enabled: bool
    # Minimum minutes between two events of this type in a session; null: the event's own cooldown.
    frequency_minutes: int | None


class SaveEventConfigBody(RequestDto):
    """Set whether an event type is enabled, for one session or globally."""

    event_type: EventType
    enabled: bool
    # Null or missing keeps the stored frequency.
    frequency_minutes: Frequency | None = None
    # Missing: the global config.
    session_key: str | None = Field(default=None, min_length=1)


class SavePartyEventConfigBody(RequestDto):
    """Set whether a shared event type is enabled for a whole party, over its sessions' own configs."""

    party_id: int
    event_type: SharedEventType
    enabled: bool
    # Null or missing keeps the stored frequency.
    frequency_minutes: Frequency | None = None


class PartyQuery(RequestDto):
    party_id: int


class UpdateEventConfigBody(RequestDto):
    # Omitted fields are left unchanged; null is a value only for the frequency.
    enabled: bool = omittable()
    frequency_minutes: Frequency | None = None

    @model_validator(mode="after")
    def _changes_something(self) -> UpdateEventConfigBody:
        if not self.model_fields_set:
            raise ValueError("Give at least one field to change")
        return self


class IngredientOfTheHourDto(ResponseDto):
    """A session's ingredient of the hour; null until a roll picks one, and once it runs out."""

    ingredient: IngredientForUserDto | None
    chosen_at: Timestamp | None
    # What a rolled pan with it earns on top.
    bonus_xp: int

    @classmethod
    def of(cls, pick: Pick | None, diet: Diet) -> IngredientOfTheHourDto:
        if pick is None:
            return cls(ingredient=None, chosen_at=None, bonus_xp=INGREDIENT_OF_THE_HOUR_BONUS)
        return cls(
            ingredient=IngredientForUserDto.of(pick.ingredient, diet),
            chosen_at=pick.chosen_at,
            bonus_xp=INGREDIENT_OF_THE_HOUR_BONUS,
        )
