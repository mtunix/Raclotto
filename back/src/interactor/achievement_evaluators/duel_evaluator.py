from back.src.interactor.achievement_evaluator import AchievementEvaluator, Audience, History
from back.src.interactor.facts import Fact, SessionClosed


class DuelEvaluator(AchievementEvaluator):
    """ "It's Time to D-D-D-Duel!": a session closes in which exactly two people made pans, one of them the user."""

    reacts_to = (SessionClosed,)

    def audience(self, fact: Fact) -> Audience:
        return "session_members"

    def progress(self, history: History) -> float:
        eaters = {pan.user_id for pan in history.session_pans}
        duel = not history.session.active and len(eaters) == 2 and history.subject.id in eaters
        return 1.0 if duel else 0.0
