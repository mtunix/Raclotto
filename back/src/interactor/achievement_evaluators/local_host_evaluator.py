from back.src.interactor.achievement_evaluator import AchievementEvaluator, History
from back.src.interactor.facts import PanRolled, SessionOpened


class LocalHostEvaluator(AchievementEvaluator):
    """ "Local Host": open a session.

    Judged when the user opens one; rolling judges it again for creators of sessions opened before
    the achievement reacted to that.
    """

    REQUIRED_SESSIONS_COUNT = 1

    reacts_to = (SessionOpened, PanRolled)

    def progress(self, history: History) -> float:
        return min(1.0, history.sessions_created / self.REQUIRED_SESSIONS_COUNT)
