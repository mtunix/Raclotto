"""Achievements: tell the module what happened, get back what changed.

    changes = Achievements().record(PanRolled(pan, user, session))
    changes = Achievements().record(PanRolled(pan, user, session), [BingoWon(user, session)])
    changes.unlocked_for(user.id)  # -> [Achievement, ...]

Which evaluators react to which fact, whom they judge, whether an
achievement can be lost again, how progress is stored and the history each
subject is judged by all live behind ``record``. What a roll won at bingo comes along
with it, and is judged by what was loaded for the roll. ``record`` flushes; the endpoint
commits the request's transaction (ADR 0008).
"""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field, replace
from datetime import datetime

from back.src.driver.database import db
from back.src.entity.achievement import Achievement
from back.src.entity.ingredient import IngredientType
from back.src.entity.pan import Pan
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.achievement_evaluator import AchievementEvaluator, Audience, History
from back.src.interactor.achievement_registry import EVALUATORS
from back.src.interactor.drawable import Drawable
from back.src.interactor.facts import (
    BingoWon,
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
from back.src.repository.bingo_card_repository import BingoCardRepository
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
    "BingoWon",
    "CatalogChanged",
    "IngredientAdded",
    "PanDeleted",
    "PanRated",
    "PanRolled",
    "SessionClosed",
    "SessionDeleted",
    "SessionOpened",
]


# What isn't unlocked never reads as 100 %, as Last Pan standing would until its session closes.
MOST_WHILE_LOCKED = 0.99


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
    bingo_winners: frozenset[int]


class Achievements:
    def __init__(self, evaluators: Mapping[str, AchievementEvaluator] | None = None, one_transaction: bool = False):
        """``evaluators`` maps achievement key to evaluator; defaults to the app's.

        ``one_transaction``: every fact comes in one transaction in which only pans are rolled (a round). What the
        first one loads then serves the others, with their pans and what those won added.
        """
        # ``user.level`` stays the level from before the round in memory, since nothing is expired; read ``level_id``.
        self._keeps_loaded = one_transaction
        self._histories: dict[int, History] = {}
        self._tables: dict[int, _Table] = {}
        self._evaluators = evaluators if evaluators is not None else EVALUATORS
        self._achievements = AchievementRepository()
        self._users = UserRepository()
        self._pans = PanRepository()
        self._bingo_cards = BingoCardRepository()
        self._ratings = RatingRepository()
        self._sessions = SessionRepository()
        self._progress = UserAchievementProgressRepository()

    def record(self, fact: Fact, wins: Sequence[BingoWon] = ()) -> AchievementChanges:
        """Judge every achievement that reacts to ``fact`` or to a win it brought; unlock, revoke and store progress."""
        db.session.flush()
        if self._tables and isinstance(fact, PanRolled):
            self._add(fact.pan)
        else:
            # Relationship collections loaded earlier in the request (pan.ratings,
            # user.achievements, ...) may predate the fact; reload them.
            db.session.expire_all()
            self._histories, self._tables = {}, {}
        changes = AchievementChanges()
        judged: dict[tuple[int, int], float] = {}
        self._judge(fact, changes, judged)
        for win in wins:
            self._add_win(win)
            self._judge(win, changes, judged)

        if not self._keeps_loaded:
            self._histories, self._tables = {}, {}
        self._progress.store(judged)
        db.session.flush()
        return changes

    def _judge(self, fact: Fact, changes: AchievementChanges, judged: dict[tuple[int, int], float]) -> None:
        histories, tables = self._histories, self._tables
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
                judged[subject.id, achievement.id] = progress

    def _add(self, pan: Pan) -> None:
        """The newest pan, to what is loaded already."""
        if pan.session_id in self._tables:
            self._tables[pan.session_id].pans.append(pan)
        author = self._histories.get(pan.user_id)
        if author is not None:
            self._histories[pan.user_id] = replace(author, own_pans=[*author.own_pans, pan])

    def _add_win(self, fact: BingoWon) -> None:
        winner, table = fact.winner.id, self._tables.get(fact.session.id)
        if table is not None:
            self._tables[fact.session.id] = replace(table, bingo_winners=table.bingo_winners | {winner})
        if winner in self._histories:
            self._histories[winner] = replace(self._histories[winner], won_bingo=True)

    def statuses(self, user: User) -> list[AchievementStatus]:
        """The achievements that can be earned or that the user holds, with unlocked flag and progress. Read-only."""
        held = {a.id for a in user.achievements}
        own_pans = self._own_pans(user)
        session = own_pans[-1].session if own_pans else self._last_joined(user)
        history = self._history(user, self._table(session), own_pans) if session else None
        stored = self._progress.of_user(user.id)

        statuses = []
        for achievement in self._achievements.all():
            evaluator = self._evaluator(achievement)
            if evaluator is None and achievement.id not in held:
                continue
            unlocked = achievement.id in held
            progress = 1.0 if unlocked else stored.get(achievement.id)
            if progress is None and history is not None and evaluator is not None:
                progress = evaluator.progress(history)
            if progress is not None and not unlocked:
                progress = min(MOST_WHILE_LOCKED, progress)
            statuses.append(AchievementStatus(achievement, unlocked, progress))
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
            return sorted(self._users.by_ids(ids).values(), key=lambda user: user.id)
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
            bingo_winners=self._bingo_cards.winners_in(session.id),
        )

    def _history(self, user: User, table: _Table, own_pans: list[Pan] | None = None) -> History:
        """``own_pans`` spares loading the user's pans again."""
        return History(
            subject=user,
            session=table.session,
            session_pans=table.pans,
            own_pans=self._own_pans(user) if own_pans is None else own_pans,
            ratings_given=self._ratings.count_by_user(user.id),
            sessions_created=len(self._sessions.by_creator(user.id)),
            drawable_fills=table.drawable_fills,
            drawable_sauces=table.drawable_sauces,
            won_bingo=user.id in table.bingo_winners,
        )

    def _latest_session(self, user: User) -> RaclottoSession | None:
        latest = self._pans.by_user(user.id, limit=1)
        if latest:
            return self._sessions.by_id(latest[0].session_id)
        return self._last_joined(user)

    def _last_joined(self, user: User) -> RaclottoSession | None:
        return user.sessions[-1] if user.sessions else None

    def _own_pans(self, user: User) -> list[Pan]:
        """The user's pans in every session, oldest first."""
        return sorted(self._pans.by_user(user.id), key=_oldest_first)


def _oldest_first(pan: Pan) -> tuple[datetime, int]:
    return pan.timestamp, pan.id
