from back.src.interactor.achievement_evaluator import AchievementEvaluator, Audience, History
from back.src.interactor.facts import Fact, SessionClosed


class LastPanStandingEvaluator(AchievementEvaluator):
    """ "Last Pan standing": the session's last pan. Judged when the session closes, for its owner."""

    reacts_to = (SessionClosed,)

    def audience(self, fact: Fact) -> Audience:
        return "last_pan_owner"

    def progress(self, history: History) -> float:
        pans = history.session_pans
        return 1.0 if pans and pans[-1].user_id == history.subject.id else 0.0
