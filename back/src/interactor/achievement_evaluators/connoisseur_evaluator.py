from back.src.driver.database import db
from back.src.entity.ingredient import Ingredient
from back.src.interactor.achievement_evaluator import AchievementEvaluator, History
from back.src.interactor.facts import Fact, IngredientAdded
from back.src.interactor.ingredient_names import same_name


class ConnoisseurEvaluator(AchievementEvaluator):
    """ "Connoisseur": add an ingredient whose name (``same_name``) no session has yet."""

    reacts_to = (IngredientAdded,)

    def judge(self, fact: Fact, history: History) -> float:
        assert isinstance(fact, IngredientAdded)  # the only fact in reacts_to
        return 1.0 if self._is_name_new(fact.ingredient) else 0.0

    def progress(self, history: History) -> float:
        # Earnable only the moment an ingredient is added: ingredients don't record their author.
        return 0.0

    @staticmethod
    def _is_name_new(ingredient: Ingredient) -> bool:
        name = same_name(ingredient.name)
        if not name:
            return False
        others = db.session.query(Ingredient.name).filter(Ingredient.id != ingredient.id).distinct()
        return all(same_name(other) != name for (other,) in others)
