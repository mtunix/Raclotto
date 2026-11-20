from back.src.entity.ingredient import IngredientType
from back.src.entity.pan import Pan
from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class JapanEvaluator(AchievementEvaluator):
    """ "JaPan": a pan in the session whose fills are all fish; sauces don't count."""

    def progress(self, history: History) -> float:
        return 1.0 if any(_only_fish(pan) for pan in history.pans) else 0.0


def _only_fish(pan: Pan) -> bool:
    fills = [i for i in pan.ingredients if i.type == IngredientType.FILL]
    return bool(fills) and all(i.fish for i in fills)
