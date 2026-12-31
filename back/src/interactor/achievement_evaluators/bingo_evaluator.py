from back.src.interactor.achievement_evaluator import AchievementEvaluator, History
from back.src.interactor.facts import BingoWon


class BingoEvaluator(AchievementEvaluator):
    """ "Connect Five": the user has a full line on their bingo card."""

    reacts_to = (BingoWon,)

    def progress(self, history: History) -> float:
        return 1.0 if history.won_bingo else 0.0
