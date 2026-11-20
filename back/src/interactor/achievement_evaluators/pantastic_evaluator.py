from back.src.entity.pan import Pan
from back.src.interactor.achievement_evaluator import AchievementEvaluator, Audience, History
from back.src.interactor.facts import Fact, PanRated

MINIMUM_RATERS = 2


def rated_pans(history: History) -> list[Pan]:
    """The session's pans that enough people have rated to compete for best or worst."""
    return [pan for pan in history.session_pans if len({r.user_id for r in pan.ratings}) >= MINIMUM_RATERS]


class PantasticEvaluator(AchievementEvaluator):
    """ "Pantastic": the session's best rated pan among those rated by two people or more; ties share it."""

    reacts_to = (PanRated,)

    def audience(self, fact: Fact) -> Audience:
        return "pan_owner"

    def progress(self, history: History) -> float:
        pans = rated_pans(history)
        if not pans:
            return 0.0
        best = max(pan.rating for pan in pans)
        return 1.0 if any(pan.user_id == history.subject.id and pan.rating == best for pan in pans) else 0.0
