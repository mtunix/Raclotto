from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class HappyNewYearEvaluator(AchievementEvaluator):
    """ "Happy New Year": the session's first pan of the year, made on New Year's Day.

    The day is part of it, or everyone's first pan in any later session would be one.
    """

    def progress(self, history: History) -> float:
        first_of_year = {pan.timestamp.year: pan for pan in reversed(history.session_pans)}.values()
        first = any(
            pan.user_id == history.subject.id and (pan.timestamp.month, pan.timestamp.day) == (1, 1)
            for pan in first_of_year
        )
        return 1.0 if first else 0.0
