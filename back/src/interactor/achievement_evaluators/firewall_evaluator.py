from back.src.entity.ingredient import IngredientTrait, IngredientType
from back.src.entity.pan import Pan
from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class FirewallEvaluator(AchievementEvaluator):
    """ "Firewall": a pan in the session with a chili and another ingredient that is a spicy sauce."""

    # What counts as spicy for a pan's XP, too.
    SPICY = 2

    def progress(self, history: History) -> float:
        return 1.0 if any(self._burns(pan) for pan in history.pans) else 0.0

    def _burns(self, pan: Pan) -> bool:
        chilis = [i for i in pan.ingredients if i.counts_as(IngredientTrait.CHILI)]
        hot_sauces = [i for i in pan.ingredients if i.type == IngredientType.SAUCE and i.spicy >= self.SPICY]
        return any(chili is not sauce for chili in chilis for sauce in hot_sauces)
