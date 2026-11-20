from back.src.entity.ingredient import IngredientType
from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class VanillaEvaluator(AchievementEvaluator):
    """ "Vanilla": a pan in the session with exactly one fill; sauces don't count."""

    def progress(self, history: History) -> float:
        single = any(sum(i.type == IngredientType.FILL for i in pan.ingredients) == 1 for pan in history.pans)
        return 1.0 if single else 0.0
