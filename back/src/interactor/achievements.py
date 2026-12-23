"""Achievements: tell the module what happened, get back what changed.

    changes = Achievements().record(PanRolled(pan, user, session))
    changes.unlocked_for(user.id)  # -> [Achievement, ...]

Which evaluators react to which fact, whom they judge, whether an
achievement can be lost again, how progress is stored and the history each
subject is judged by all live behind ``record``. ``record`` flushes; the endpoint
commits the request's transaction (ADR 0008).
"""

from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import datetime

from back.src.driver.database import db
from back.src.entity.achievement import Achievement
from back.src.entity.ingredient import IngredientType
from back.src.entity.pan import Pan
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.achievement_evaluator import AchievementEvaluator, Audience, History
from back.src.interactor.achievement_registry import get_registry
from back.src.interactor.drawable import Drawable
from back.src.interactor.facts import (
    CatalogChanged,
    Fact,
    IngredientAdded,
    PanDeleted,
    PanRated,
    PanRolled,
    SessionClosed,
    SessionDeleted,
    SessionOpened,
)
from back.src.repository.achievement_repository import AchievementRepository
from back.src.repository.pan_repository import PanRepository
from back.src.repository.rating_repository import RatingRepository
from back.src.repository.session_repository import SessionRepository
from back.src.repository.user_achievement_progress_repository import (
    UserAchievementProgressRepository,
)
from back.src.repository.user_repository import UserRepository

__all__ = [
    "AchievementChanges",
    "AchievementStatus",
    "Achievements",
    "CatalogChanged",
    "IngredientAdded",
    "PanDeleted",
    "PanRated",
    "PanRolled",
    "SessionClosed",
    "SessionDeleted",
    "SessionOpened",
]


@dataclass
class AchievementChanges:
    unlocked: list[tuple[int, Achievement]] = field(default_factory=list)
    revoked: list[tuple[int, Achievement]] = field(default_factory=list)

    def unlocked_for(self, user_id: int) -> list[Achievement]:
        return [a for uid, a in self.unlocked if uid == user_id]

    def revoked_for(self, user_id: int) -> list[Achievement]:
        return [a for uid, a in self.revoked if uid == user_id]


@dataclass
class AchievementStatus:
    achievement: Achievement
    unlocked: bool
    progress: float | None


@dataclass(frozen=True)
class _Table:
    """What a session's members are judged by alike, loaded once per fact."""

    session: RaclottoSession
    pans: list[Pan]
    drawable_fills: frozenset[int]
    drawable_sauces: frozenset[int]


class Achievements:
    def __init__(self, evaluators: Mapping[str, AchievementEvaluator] | None = None):
        """``evaluators`` maps achievement key to evaluator; defaults to the app registry."""
        self._evaluators = evaluators if evaluators is not None else get_registry().evaluators
        self._achievements = AchievementRepository()
        self._users = UserRepository()
        self._pans = PanRepository()
        self._ratings = RatingRepository()
        self._sessions = SessionRepository()
        self._progress = UserAchievementProgressRepository()

    def record(self, fact: Fact) -> AchievementChanges:
        """Judge every achievement that reacts to ``fact``; unlock, revoke and store progress."""
        # Relationship collections loaded earlier in the request (pan.ratings,
        # user.achievements, ...) may predate the fact; reload them.
        db.session.flush()
        db.session.expire_all()

        changes = AchievementChanges()
        histories: dict[int, History] = {}
        tables: dict[int, _Table] = {}

        for achievement in self._achievements.all():
            evaluator = self._evaluator(achievement)
            if evaluator is None or not isinstance(fact, evaluator.reacts_to):
                continue

            for subject in self._audience(evaluator.audience(fact), fact):
                held = achievement in subject.achievements
                if held and not evaluator.revocable:
                    continue

                if subject.id not in histories:
                    session = self._judged_in(subject, fact)
                    if session.id not in tables:
                        tables[session.id] = self._table(session)
                    histories[subject.id] = self._history(subject, tables[session.id])
                progress = min(1.0, evaluator.judge(fact, histories[subject.id]))

                if progress >= 1.0 and not held:
                    subject.achievements.append(achievement)
                    changes.unlocked.append((subject.id, achievement))
                elif progress < 1.0 and held:
                    subject.achievements.remove(achievement)
                    changes.revoked.append((subject.id, achievement))
                self._progress.create_or_update(subject.id, achievement.id, progress)

        db.session.flush()
        return changes

    def statuses(self, user: User) -> list[AchievementStatus]:
        """Every achievement with the user's unlocked flag and progress. Read-only."""
        held = {a.id for a in user.achievements}
        session = self._latest_session(user)
        history = self._history(user, self._table(session)) if session else None

        statuses = []
        for achievement in self._achievements.all():
            stored = self._progress.by_user_and_achievement(user.id, achievement.id)
            progress = 1.0 if achievement.id in held else stored.progress_value if stored else None
            evaluator = self._evaluator(achievement)
            if progress is None and history is not None and evaluator is not None:
                progress = evaluator.progress(history)
            statuses.append(AchievementStatus(achievement, achievement.id in held, progress))
        return statuses

    def _evaluator(self, achievement: Achievement) -> AchievementEvaluator | None:
        if achievement.key is None:
            return None
        return self._evaluators.get(achievement.key)

    def _audience(self, audience: Audience, fact: Fact) -> list[User]:
        if audience == "actor":
            return [fact.actor] if fact.actor is not None else []
        if audience == "pan_owner":
            if not isinstance(fact, (PanRolled, PanRated)):
                raise ValueError(f"{type(fact).__name__} is about no pan, so it has no pan owner")
            owner = self._users.by_id(fact.pan.user_id)
            return [owner] if owner else []
        if audience == "session_members":
            if isinstance(fact, SessionDeleted):
                ids = {member.id for member in fact.members}
            else:
                ids = set(self._users.get_users_in_session(fact.session.id))
            if fact.actor is not None:
                ids.add(fact.actor.id)
            return [u for u in (self._users.by_id(i) for i in sorted(ids)) if u]
        if audience == "last_pan_owner":
            last = self._pans.of_session(fact.session.id)[-1:]
            owner = self._users.by_id(last[0].user_id) if last else None
            return [owner] if owner else []
        raise ValueError(f"Unknown audience {audience!r}")

    def _judged_in(self, user: User, fact: Fact) -> RaclottoSession:
        """The fact's session; after a session is deleted, the one the user was last in, else the empty deleted one."""
        if isinstance(fact, SessionDeleted):
            return self._latest_session(user) or fact.session
        return fact.session

    def _table(self, session: RaclottoSession) -> _Table:
        pool = Drawable(session)
        return _Table(
            session=session,
            pans=self._pans.of_session(session.id),
            drawable_fills=frozenset(i.id for i in pool.of_type(IngredientType.FILL)),
            drawable_sauces=frozenset(i.id for i in pool.of_type(IngredientType.SAUCE)),
        )

    def _history(self, user: User, table: _Table) -> History:
        return History(
            subject=user,
            session=table.session,
            session_pans=table.pans,
            own_pans=sorted(self._pans.by_user(user.id), key=_oldest_first),
            ratings_given=self._ratings.count_by_user(user.id),
            sessions_created=len(self._sessions.by_creator(user.id)),
            drawable_fills=table.drawable_fills,
            drawable_sauces=table.drawable_sauces,
        )

    def _latest_session(self, user: User) -> RaclottoSession | None:
        latest = self._pans.by_user(user.id, limit=1)
        if latest:
            return self._sessions.by_id(latest[0].session_id)
        return user.sessions[-1] if user.sessions else None


def _oldest_first(pan: Pan) -> tuple[datetime, int]:
    return pan.timestamp, pan.id
