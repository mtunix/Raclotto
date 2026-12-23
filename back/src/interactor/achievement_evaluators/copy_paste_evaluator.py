from back.src.entity.pan import Pan
from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


def _contents(pan: Pan) -> frozenset[int]:
    return frozenset(ingredient.id for ingredient in pan.ingredients)


class CopyPasteEvaluator(AchievementEvaluator):
    """ "Copy & Paste": a hand-picked pan with exactly the ingredients of someone else's earlier pan in the session.

    A roll that happens to match rebuilds nothing.
    """

    def progress(self, history: History) -> float:
        others: set[frozenset[int]] = set()
        for pan in history.session_pans:
            if pan.user_id != history.subject.id:
                others.add(_contents(pan))
            elif pan.hand_picked and _contents(pan) in others:
                return 1.0
        return 0.0
