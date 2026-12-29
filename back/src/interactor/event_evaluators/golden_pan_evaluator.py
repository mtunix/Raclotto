from datetime import timedelta

from back.src.interactor.event_data import GoldenPanData
from back.src.interactor.event_evaluator import ChanceEvaluator, Triggered
from back.src.interactor.facts import PanRolled
from back.src.interactor.golden_pan import EVENT_TYPE, GoldenPan
from back.src.repository.user_repository import UserRepository


class GoldenPanEvaluator(ChanceEvaluator):
    """Promises double XP to whoever rolls next after the roller; never a second one while one waits."""

    event_type = EVENT_TYPE
    cooldown = timedelta(minutes=30)

    def surprise(self, fact: PanRolled) -> Triggered | None:
        alone = not UserRepository().get_users_in_session(fact.session.id) - {fact.user.id}
        if alone or fact.pan.golden or GoldenPan().waiting(fact.session) is not None:
            return None
        return Triggered(
            f"Golden pan! Whoever rolls next after {fact.user.name} earns double XP.",
            GoldenPanData(user_id=fact.user.id, user_name=fact.user.name),
        )
