from back.src.interactor.achievement_evaluator import AchievementEvaluator, History
from back.src.interactor.facts import PanRated


class LocalGuideEvaluator(AchievementEvaluator):
    """ "Local Guide": rate ten pans."""

    REQUIRED_RATINGS_COUNT = 10

    reacts_to = (PanRated,)

    def progress(self, history: History) -> float:
        return min(1.0, history.ratings_given / self.REQUIRED_RATINGS_COUNT)
