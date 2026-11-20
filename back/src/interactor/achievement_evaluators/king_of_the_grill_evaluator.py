from collections import Counter

from back.src.interactor.achievement_evaluator import AchievementEvaluator, Audience, History
from back.src.interactor.facts import Fact, PanDeleted, PanRolled, SessionDeleted


class KingOfTheGrillEvaluator(AchievementEvaluator):
    """ "King of the Grill": the most pans in the session; ties share it.

    Every member is judged again whenever a pan is rolled or deleted there, since either can change
    who has the most, and when the session is deleted.
    """

    reacts_to = (PanRolled, PanDeleted, SessionDeleted)
    revocable = True

    def audience(self, fact: Fact) -> Audience:
        return "session_members"

    def progress(self, history: History) -> float:
        counts = Counter(pan.user_id for pan in history.session_pans)
        most = max(counts.values(), default=0)
        return counts[history.subject.id] / most if most else 0.0
