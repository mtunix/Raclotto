"""Event data: what each type of session event says beside its message, declared once for whoever writes or reads it.

    Triggered(message, PanSwapData(pan1_id=..., ...))
    read(event, PanSwapData)   # None if what is stored doesn't fit

``EventDto`` answers with the same shapes, so the browser's types come from here too. Stored events outlive the code
that wrote them: a field that came later is ``NotRequired``, one that went is ignored, and one that is renamed or
gets another type needs its old rows converted, or they are told without their data. The whole table reads an event,
so nothing in it may tell of somebody's diet (ADR 0018), but for ``AllergenAddedData``, which only its reader gets.
"""

from collections.abc import Mapping
from functools import cache
from typing import Any, Literal, NotRequired, TypedDict

from pydantic import TypeAdapter, ValidationError

from back.src.entity.event import Event


class PanPair(TypedDict):
    """What every event that pairs up two pans says."""

    pan1_id: int
    pan2_id: int


class TradeIds(PanPair):
    """Who is to hand whom food of which pan: all that decides about somebody's food reads no more than this."""

    pan1_user_id: int
    pan2_user_id: int


class TradeData(TradeIds):
    pan1_user_name: str
    pan2_user_name: str
    # Missing in events from before trades named them.
    pan1_name: NotRequired[str | None]
    pan2_name: NotRequired[str | None]


class PanSwapData(TradeData):
    time_window_minutes: int


class SauceRouletteData(TradeData):
    pass


class TwinPanData(PanPair):
    # Missing in events from before they told either of the two so.
    pan1_user_id: NotRequired[int]
    pan2_user_id: NotRequired[int]
    pan1_user_name: str
    pan1_session_name: str
    pan2_user_name: str
    pan2_session_name: str
    time_window_minutes: int


class IngredientOfTheHourData(TypedDict):
    ingredient_id: int
    ingredient_name: str | None


class GoldenPanData(TypedDict):
    # Who found it.
    user_id: int
    user_name: str
    # Only once somebody got it.
    claimed_by_user_name: NotRequired[str]


class CheeseStrikeData(TypedDict):
    minutes: int


class ServedPan(TypedDict):
    user_id: int
    pan_id: int


class RoundData(TypedDict):
    # Who rolled it; the id is missing in events from before they told that person so.
    user_id: NotRequired[int]
    user_name: str
    count: int
    # In the order they were rolled.
    pans: list[ServedPan]
    # Names the round when it is asked for again (ADR 0018).
    round_id: str


class BingoWinner(TypedDict):
    user_id: int
    user_name: str


class BingoData(TypedDict):
    # Everybody who won with the same pan, by name.
    winners: list[BingoWinner]
    # How many had counted in the game by then, that one included.
    pans: int
    # Its key: a win is no news any more once another game has replaced it.
    game: str


# The browser has the words for each (`events.cheer.greetings`); one that goes leaves its old events without their data.
Greeting = Literal["more_cheese", "enjoy_your_meal", "cheers", "doing_great"]


class CheerData(TypedDict):
    """Told in the session it was sent to; who sent it and from where are named as they were then."""

    greeting: Greeting
    user_name: str
    session_name: str


class AllergenAddedData(TypedDict):
    ingredient_name: str | None
    allergens: list[str]
    pan_name: str | None
    # Only if the pan is that of somebody without a phone.
    eater_name: NotRequired[str]


EventData = (
    PanSwapData
    | SauceRouletteData
    | TwinPanData
    | IngredientOfTheHourData
    | GoldenPanData
    | CheeseStrikeData
    | RoundData
    | BingoData
    | CheerData
    | AllergenAddedData
)


@cache
def _adapter(shape: Any) -> TypeAdapter[Any]:
    return TypeAdapter(shape)


def read[T: Mapping[str, object]](event: Event, shape: type[T]) -> T | None:
    """The event's data in this shape, or in one it extends; None if it doesn't fit: no old row may fail a request."""
    try:
        data: T = _adapter(shape).validate_python(event.data, strict=True)
    except ValidationError:
        return None
    return data
