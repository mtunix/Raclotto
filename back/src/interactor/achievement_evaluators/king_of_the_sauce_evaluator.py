from back.src.entity.ingredient import IngredientType
from back.src.interactor.achievement_evaluator import AchievementEvaluator, Audience, History
from back.src.interactor.facts import CatalogChanged, Fact, IngredientAdded, PanDeleted, PanRolled, SessionDeleted


class KingOfTheSauceEvaluator(AchievementEvaluator):
    """ "King of the Sauce": the user has had a pan with every drawable sauce of the session.

    Lost again when new sauces appear, so catalog changes re-judge every member of the session, when
    its author deletes the only pan with a sauce, or when the session is deleted.
    """

    reacts_to = (PanRolled, PanDeleted, IngredientAdded, CatalogChanged, SessionDeleted)
    revocable = True

    def audience(self, fact: Fact) -> Audience:
        return "actor" if isinstance(fact, (PanRolled, PanDeleted)) else "session_members"

    def progress(self, history: History) -> float:
        sauces = history.drawable_sauces
        if not sauces:
            return 0.0
        had = {i.id for pan in history.pans for i in pan.ingredients if i.type == IngredientType.SAUCE}
        return len(had & sauces) / len(sauces)
