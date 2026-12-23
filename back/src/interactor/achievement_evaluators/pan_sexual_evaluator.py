from statistics import mean

from back.src.interactor.achievement_evaluator import AchievementEvaluator, History
from back.src.interactor.facts import PanRated

STARS = 4


class PanSexualEvaluator(AchievementEvaluator):
    """ "Pan Sexual": the user gives their own pans, in every session, 4 stars or more on average."""

    reacts_to = (PanRated,)

    def progress(self, history: History) -> float:
        user_id = history.subject.id
        stars = [r.rating for pan in history.own_pans for r in pan.ratings if r.user_id == user_id]
        return min(1.0, mean(stars) / STARS) if stars else 0.0
