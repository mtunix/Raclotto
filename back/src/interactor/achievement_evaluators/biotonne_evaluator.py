from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class BiotonneEvaluator(AchievementEvaluator):
    """ "Biotonne": five pans in the session with nothing but vegan ingredients."""

    REQUIRED_PANS_COUNT = 5

    def progress(self, history: History) -> float:
        vegan = [pan for pan in history.pans if pan.ingredients and all(i.vegan for i in pan.ingredients)]
        return min(1.0, len(vegan) / self.REQUIRED_PANS_COUNT)
