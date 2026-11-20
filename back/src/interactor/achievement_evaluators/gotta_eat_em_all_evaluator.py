from back.src.entity.ingredient import IngredientType
from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class GottaEatEmAllEvaluator(AchievementEvaluator):
    """ "Gotta eat'em all!": the user has had every drawable fill of the session, sauces aside.

    A fill made unavailable no longer stands in the way.
    """

    def progress(self, history: History) -> float:
        fills = history.drawable_fills
        if not fills:
            return 0.0
        eaten = {i.id for pan in history.pans for i in pan.ingredients if i.type == IngredientType.FILL}
        return len(eaten & fills) / len(fills)
