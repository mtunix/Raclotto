from back.src.entity.ingredient import IngredientTrait
from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class CheeseNotFoundEvaluator(AchievementEvaluator):
    """ "404 Cheese not found": a pan in the session whose roll for cheese gave none, without a cheese in it.

    Only that roll says so: without it, a pan has no cheese either while nobody has given its ingredients traits.
    """

    def progress(self, history: History) -> float:
        for pan in history.pans:
            asked_in_vain = pan.rolled_cheese and pan.cheese_level == 0
            if asked_in_vain and not any(i.counts_as(IngredientTrait.CHEESE) for i in pan.ingredients):
                return 1.0
        return 0.0
