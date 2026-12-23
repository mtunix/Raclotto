from back.src.entity.ingredient import IngredientTrait
from back.src.entity.pan import Pan
from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class PandaEvaluator(AchievementEvaluator):
    """ "Panda": a pan in the session of exactly five ingredients, sauces included, all vegetables, and no cheese."""

    REQUIRED_VEGETABLES_COUNT = 5

    def progress(self, history: History) -> float:
        return 1.0 if any(self._only_vegetables(pan) for pan in history.pans) else 0.0

    def _only_vegetables(self, pan: Pan) -> bool:
        return (
            len(pan.ingredients) == self.REQUIRED_VEGETABLES_COUNT
            and all(i.counts_as(IngredientTrait.VEGETABLE) for i in pan.ingredients)
            and not pan.cheese_level
        )
