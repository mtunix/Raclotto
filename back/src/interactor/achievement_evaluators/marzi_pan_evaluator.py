from back.src.entity.ingredient import IngredientType
from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class MarziPanEvaluator(AchievementEvaluator):
    """ "Marzi-Pan": a pan in the session whose fills are all sweet; sauces don't count."""

    def progress(self, history: History) -> float:
        for pan in history.pans:
            fills = [i for i in pan.ingredients if i.type == IngredientType.FILL]
            if fills and all(i.sweet for i in fills):
                return 1.0
        return 0.0
