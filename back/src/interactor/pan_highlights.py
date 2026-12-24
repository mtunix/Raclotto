"""Pan highlights: what makes a pan stand out on its card.

    highlights = PanHighlights().of(pans)   # pan id -> its highlights, in HIGHLIGHTS order

A pan is top rated with an average of at least 4.5 stars from at least two ratings; it carries
the ingredient of the hour it was rolled with; it was the golden pan; and it took part in a pan
swap, twin pan or sauce roulette, whichever session announced it. Read-only.
"""

from collections.abc import Collection
from typing import Literal, get_args

from back.src.entity.pan import Pan
from back.src.interactor.event_data import PanPair, read
from back.src.repository.event_repository import EventRepository

PanHighlight = Literal["top_rated", "ingredient_of_the_hour", "pan_swap", "twin_pan", "golden_pan", "sauce_roulette"]
HIGHLIGHTS: tuple[PanHighlight, ...] = get_args(PanHighlight)

TOP_RATING = 4.5
TOP_RATED_MIN_RATINGS = 2
# The events whose data names the pans they paired up.
_PAIRING_EVENTS: tuple[PanHighlight, ...] = ("pan_swap", "twin_pan", "sauce_roulette")


class PanHighlights:
    def __init__(self, events: EventRepository | None = None):
        self._events = events or EventRepository()

    def of(self, pans: Collection[Pan]) -> dict[int, list[PanHighlight]]:
        paired = self._paired({pan.session_id for pan in pans})
        return {pan.id: _highlights(pan, paired) for pan in pans}

    def _paired(self, session_ids: set[int]) -> dict[str, set[int]]:
        """The ids of the pans each pairing event named."""
        paired: dict[str, set[int]] = {event_type: set() for event_type in _PAIRING_EVENTS}
        if not session_ids:
            return paired
        for event in self._events.of_types(session_ids, _PAIRING_EVENTS):
            pair = read(event, PanPair)
            if pair is not None:
                paired[event.event_type].update((pair["pan1_id"], pair["pan2_id"]))
        return paired


def _highlights(pan: Pan, paired: dict[str, set[int]]) -> list[PanHighlight]:
    found = {
        "top_rated": len(pan.ratings) >= TOP_RATED_MIN_RATINGS and pan.rating >= TOP_RATING,
        "ingredient_of_the_hour": pan.ingredient_of_the_hour,
        "pan_swap": pan.id in paired["pan_swap"],
        "twin_pan": pan.id in paired["twin_pan"],
        "golden_pan": pan.golden,
        "sauce_roulette": pan.id in paired["sauce_roulette"],
    }
    return [highlight for highlight in HIGHLIGHTS if found[highlight]]
