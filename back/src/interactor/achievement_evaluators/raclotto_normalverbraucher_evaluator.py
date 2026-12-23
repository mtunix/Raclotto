from back.src.entity.ingredient import IngredientTrait
from back.src.entity.pan import Pan
from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class RaclottoNormalverbraucherEvaluator(AchievementEvaluator):
    """ "Raclotto Normalverbraucher": a pan in the session with a potato and cheese, as an ingredient or rolled."""

    def progress(self, history: History) -> float:
        return 1.0 if any(_has_potato(pan) and _has_cheese(pan) for pan in history.pans) else 0.0


def _has_potato(pan: Pan) -> bool:
    return any(i.counts_as(IngredientTrait.POTATO) for i in pan.ingredients)


def _has_cheese(pan: Pan) -> bool:
    return (pan.cheese_level or 0) > 0 or any(i.counts_as(IngredientTrait.CHEESE) for i in pan.ingredients)
