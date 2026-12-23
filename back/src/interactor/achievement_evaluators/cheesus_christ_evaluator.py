from back.src.entity.ingredient import IngredientTrait
from back.src.entity.pan import Pan
from back.src.interactor.achievement_evaluator import AchievementEvaluator, History
from back.src.interactor.ingredient_names import same_name


class CheesusChristEvaluator(AchievementEvaluator):
    """ "Cheesus Christ": a pan in the session with three cheeses of different names."""

    REQUIRED_CHEESES_COUNT = 3

    def progress(self, history: History) -> float:
        most = max((_cheeses(pan) for pan in history.pans), default=0)
        return min(1.0, most / self.REQUIRED_CHEESES_COUNT)


def _cheeses(pan: Pan) -> int:
    return len({same_name(i.name) for i in pan.ingredients if i.counts_as(IngredientTrait.CHEESE)})
