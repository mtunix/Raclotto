from enum import StrEnum
from typing import Annotated, Any

from pydantic import Field, model_validator

from back.src.dto.base import RequestDto, ResponseDto, Timestamp, omittable
from back.src.dto.ingredient import IngredientForUserDto
from back.src.interactor.diet import Diet
from back.src.interactor.events import MAX_FREQUENCY_MINUTES
from back.src.interactor.ingredient_of_the_hour import Pick
from back.src.interactor.levels import INGREDIENT_OF_THE_HOUR_BONUS


class EventType(StrEnum):
    """The types the backend evaluates; only these can be configured, and the frontend translates each.

    Responses carry any stored type, since the old API saved configs for any.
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


class EventDto(ResponseDto):
    id: int
    session_id: int
    event_type: str
    # Whatever the event's evaluator stored; the frontend fills it into its text for the type. pan_swap:
    # pan1_id, pan1_name, pan1_user_id, pan1_user_name, pan2_id, pan2_name, pan2_user_id, pan2_user_name,
    # time_window_minutes;
    # ingredient_of_the_hour: ingredient_id, ingredient_name; twin_pan: pan1_id, pan1_user_name,
    # pan1_session_name, pan2_id, pan2_user_name, pan2_session_name, time_window_minutes; golden_pan:
    # user_id, user_name and, once someone got it, claimed_by_user_name; cheese_strike: minutes, from
    # created_at; sauce_roulette: like pan_swap, without the window. round, which is no EventType since nothing
    # configures it: user_name (who rolled it), count, and pans, a list of user_id and pan_id. allergen_added,
    # which is none either and only its reader gets: ingredient_name, allergens, pan_name and, if the pan is that
    # of somebody without a phone, eater_name.
    data: dict[str, Any] | None
    created_at: Timestamp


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
