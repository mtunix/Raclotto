"""Ingredient of the hour: one available fill per session, changing at most once an hour.

    pick = IngredientOfTheHour().current(session)   # None: none picked yet, or no longer drawable
    pick.ingredient, pick.chosen_at
    IngredientOfTheHour.shared_candidates(party, current)   # {name: each active place's fill}

It is the ingredient of the session's latest ``ingredient_of_the_hour`` event. Its evaluator picks
the first with the session's first pan. The next one comes once the event is off cooldown (an hour,
or the session's frequency) and is drawn as the table's next surprise (``Events``), so a pick stays
a while longer than its hour. A rolled pan that contains it
earns bonus XP (``Levels``), and users who opt in (``User.add_ingredient_of_the_hour``) get it in
every rolled pan their diet allows (``PanRoll``). A party shares one pick: a name drawable in every
active place, each of which records it with its own ingredient; with no fill common to them all,
each session picks its own. Read-only.
"""

from dataclasses import dataclass
from datetime import datetime

from back.src.entity.ingredient import Ingredient, IngredientType
from back.src.entity.party import Party
from back.src.entity.raclotto_session import RaclottoSession
from back.src.interactor.drawable import Drawable
from back.src.interactor.event_data import IngredientOfTheHourData, read
from back.src.interactor.ingredient_names import same_name
from back.src.repository.event_repository import EventRepository

EVENT_TYPE = "ingredient_of_the_hour"


@dataclass(frozen=True)
class Pick:
    ingredient: Ingredient
    chosen_at: datetime


class IngredientOfTheHour:
    def __init__(self) -> None:
        self._events = EventRepository()

    def current(self, session: RaclottoSession) -> Pick | None:
        event = self._events.latest(session.id, EVENT_TYPE)
        data = read(event, IngredientOfTheHourData) if event is not None else None
        if event is None or data is None:
            return None
        drawable = Drawable(session).by_ids([data["ingredient_id"]], IngredientType.FILL)
        return Pick(ingredient=drawable[0], chosen_at=event.created_at) if drawable else None

    @staticmethod
    def candidates(session: RaclottoSession, current: Pick | None) -> list[Ingredient]:
        """The session's drawable fills, without the current pick."""
        fills = Drawable(session).of_type(IngredientType.FILL)
        return [fill for fill in fills if current is None or fill.id != current.ingredient.id]

    @staticmethod
    def shared_candidates(party: Party, current: Pick | None) -> dict[str, list[Ingredient]]:
        """Per name drawable in every active place of the party but the current pick's, each place's fill of it.

        The fills are in the order of the places; none with fewer than two active places.
        """
        places = [session for session in party.sessions if session.active]
        if len(places) < 2:
            return {}
        by_place = []
        for place in places:
            fills: dict[str, Ingredient] = {}
            for fill in sorted(Drawable(place).of_type(IngredientType.FILL), key=lambda fill: fill.id):
                key = same_name(fill.name)
                if key is not None:
                    fills.setdefault(key, fill)
            by_place.append(fills)
        common = set.intersection(*(set(fills) for fills in by_place))
        common.discard(same_name(current.ingredient.name) if current is not None else None)
        return {key: [fills[key] for fills in by_place] for key in sorted(common)}
