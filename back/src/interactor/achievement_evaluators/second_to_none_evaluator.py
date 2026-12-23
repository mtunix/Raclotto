from back.src.interactor.achievement_evaluator import AchievementEvaluator, History

LAST_MINUTE = (12, 31, 23, 59)


class SecondToNoneEvaluator(AchievementEvaluator):
    """ "Second to None": a pan in the last minute of the year."""

    def progress(self, history: History) -> float:
        made = (pan.timestamp for pan in history.pans)
        return 1.0 if any((at.month, at.day, at.hour, at.minute) == LAST_MINUTE for at in made) else 0.0
