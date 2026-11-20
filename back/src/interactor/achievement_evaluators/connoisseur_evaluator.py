from sqlalchemy import func

from back.src.driver.database import db
from back.src.entity.ingredient import Ingredient
from back.src.interactor.achievement_evaluator import AchievementEvaluator, History
from back.src.interactor.facts import Fact, IngredientAdded


class ConnoisseurEvaluator(AchievementEvaluator):
    """ "Connoisseur": add an ingredient whose name (ignoring case and whitespace) no session has yet."""

    reacts_to = (IngredientAdded,)

    def judge(self, fact: Fact, history: History) -> float:
        assert isinstance(fact, IngredientAdded)  # the only fact in reacts_to
        return 1.0 if self._is_name_new(fact.ingredient) else 0.0

    def progress(self, history: History) -> float:
        # Earnable only the moment an ingredient is added: ingredients don't record their author.
        return 0.0

    @staticmethod
    def _is_name_new(ingredient: Ingredient) -> bool:
        if not ingredient.name or not ingredient.name.strip():
            return False
        normalized = ingredient.name.lower().strip()
        clash = (
            db.session.query(Ingredient.id)
            .filter(func.lower(func.trim(Ingredient.name)) == normalized)
            .filter(Ingredient.id != ingredient.id)
            .first()
        )
        return clash is None
