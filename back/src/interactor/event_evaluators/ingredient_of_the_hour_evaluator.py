import random

from back.src.entity.ingredient import Ingredient
from back.src.entity.raclotto_session import RaclottoSession
from back.src.interactor.event_data import IngredientOfTheHourData
from back.src.interactor.event_evaluator import EventEvaluator, Triggered
from back.src.interactor.facts import Fact, PanRolled
from back.src.interactor.ingredient_of_the_hour import EVENT_TYPE, IngredientOfTheHour


class IngredientOfTheHourEvaluator(EventEvaluator):
    """Picks the session's next ingredient of the hour, never the current one again.

    In a party it picks one for every active place, by name, when they share a fill.
    """

    event_type = EVENT_TYPE
    # Its hour being up already, it goes before most others.
    weight = 4

    def __init__(self, rng: random.Random | None = None):
        self._rng = rng or random.Random()

    def waits(self, fired_before: bool) -> bool:
        """The first comes with the first pan, so that every evening has one from the start."""
        return fired_before

    def evaluate(self, fact: Fact) -> Triggered | list[Triggered] | None:
        if not isinstance(fact, PanRolled):
            return None
        picks = IngredientOfTheHour()
        current = picks.current(fact.session)
        if fact.session.party is not None:
            shared = picks.shared_candidates(fact.session.party, current)
            if shared:
                fills = shared[self._rng.choice(sorted(shared))]
                return [self._announce(fill, fill.session) for fill in fills]
        candidates = picks.candidates(fact.session, current)
        if not candidates:
            return None
        return self._announce(self._rng.choice(candidates), None)

    @staticmethod
    def _announce(ingredient: Ingredient, session: RaclottoSession | None) -> Triggered:
        return Triggered(
            message=f"Ingredient of the hour: {ingredient.name}",
            data=IngredientOfTheHourData(ingredient_id=ingredient.id, ingredient_name=ingredient.name),
            session=session,
        )
