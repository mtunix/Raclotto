from back.src.entity.ingredient import IngredientTrait
from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class PaniniEvaluator(AchievementEvaluator):
    """ "Panini": a pan in the session with dough."""

    def progress(self, history: History) -> float:
        with_dough = any(i.counts_as(IngredientTrait.DOUGH) for pan in history.pans for i in pan.ingredients)
        return 1.0 if with_dough else 0.0
