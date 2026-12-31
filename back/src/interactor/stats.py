"""Stats: the dashboard of one session, of a party, or of all time.

    dashboard = Stats().of(SessionScope(session_key))
    dashboard = Stats().of(PartyScope(party_id))
    dashboard = Stats().of(ALL_TIME)

All three are the same figures over a different set of sessions: one, the party's, or every one.
The feed holds the newest pans (thirty of a session or party, ten of all time) and the twenty
newest events, whoever dismissed them (none for all time). The counters count pans, ratings and
people (members and anyone who rolled). Tonight's standings rank everyone in those sessions by
what their pans there earned, and the places give each session's own figures and ingredient of
the hour, closed sessions included; all time has neither. Each session has its own catalog, so
the ten best rated and the ten most used ingredients are merged by name (``same_name``) and type.
The leaderboard is always the all-time one; an unknown session or party has nothing else.
Read-only.
"""

from collections import Counter, defaultdict
from dataclasses import dataclass, field
from functools import cache

from back.src.entity.event import Event
from back.src.entity.ingredient import Ingredient, IngredientType
from back.src.entity.pan import Pan
from back.src.entity.party import Party
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.ingredient_names import same_name
from back.src.interactor.ingredient_of_the_hour import IngredientOfTheHour
from back.src.interactor.levels import Levels
from back.src.interactor.names import clean_name
from back.src.interactor.session_recap import Participant, rank_participants
from back.src.repository.achievement_repository import AchievementRepository
from back.src.repository.base_repository import BaseRepository
from back.src.repository.event_repository import EventRepository
from back.src.repository.ingredient_repository import IngredientRepository
from back.src.repository.pan_repository import PanRepository
from back.src.repository.rating_repository import RatingRepository
from back.src.repository.session_repository import SessionRepository
from back.src.repository.user_repository import UserRepository

LIMIT = 10
SESSION_PANS = 30
SESSION_EVENTS = 20
SESSION_CHEERS = 3


@dataclass(frozen=True)
class SessionScope:
    session_key: str


@dataclass(frozen=True)
class PartyScope:
    party_id: int


@dataclass(frozen=True)
class AllTime:
    pass


ALL_TIME = AllTime()
type Scope = SessionScope | PartyScope | AllTime
# (user_id, name, total_points, achievement_count) of every user, best first.
type Leaderboard = list[tuple[int, str, int, int]]


@dataclass(frozen=True)
class NamedIngredient:
    """The ingredients of one name and type across catalogs, under the name most of their pans had."""

    # None only for rows stored before names were required.
    name: str | None
    type: IngredientType


@dataclass(frozen=True)
class Place:
    """One session of the scope, with its own figures."""

    session: RaclottoSession
    pan_count: int
    people: int
    xp: int
    # Average stars of its rated pans; None while none is rated.
    average_rating: float | None
    ingredient_of_the_hour: Ingredient | None


@dataclass(frozen=True)
class Dashboard:
    leaderboard: Leaderboard
    pans: list[Pan] = field(default_factory=list)
    # Authors of the pans, by id.
    authors: dict[int, User] = field(default_factory=dict)
    # Newest first.
    events: list[Event] = field(default_factory=list)
    pan_count: int = 0
    rating_count: int = 0
    people: int = 0
    # Most XP first.
    standings: list[Participant] = field(default_factory=list)
    places: list[Place] = field(default_factory=list)
    # With the average stars of the pans one of them was in.
    top_rated: list[tuple[NamedIngredient, float]] = field(default_factory=list)
    # With the number of pans one of them was in.
    most_used: list[tuple[NamedIngredient, int]] = field(default_factory=list)


class Stats:
    def __init__(self, levels: Levels | None = None) -> None:
        self._levels = levels or Levels()
        self._achievements = AchievementRepository()
        self._events = EventRepository()
        self._ingredients = IngredientRepository()
        self._parties = BaseRepository(Party)
        self._pans = PanRepository()
        self._ratings = RatingRepository()
        self._sessions = SessionRepository()
        self._users = UserRepository()

    def of(self, scope: Scope) -> Dashboard:
        leaderboard = self._achievements.standings()
        if isinstance(scope, AllTime):
            return self._dashboard(leaderboard, None)
        sessions = self._sessions_of(scope)
        if not sessions:
            return Dashboard(leaderboard=leaderboard)
        return self._dashboard(leaderboard, sessions)

    def _sessions_of(self, scope: SessionScope | PartyScope) -> list[RaclottoSession]:
        if isinstance(scope, SessionScope):
            session = self._sessions.by_key(scope.session_key)
            return [session] if session is not None else []
        party = self._parties.by_id(scope.party_id)
        return list(party.sessions) if party is not None else []

    def _dashboard(
        self, leaderboard: list[tuple[int, str, int, int]], sessions: list[RaclottoSession] | None
    ) -> Dashboard:
        ids = [session.id for session in sessions] if sessions is not None else None
        pans = self._pans.newest(ids, SESSION_PANS if ids is not None else LIMIT)
        top_rated, most_used = self._ingredient_rankings(ids)
        standings, places = self._tonight(sessions) if sessions is not None else ([], [])
        return Dashboard(
            leaderboard=leaderboard,
            pans=pans,
            authors=self._users.by_ids(pan.user_id for pan in pans),
            events=self._events.recent(ids, SESSION_EVENTS, SESSION_CHEERS) if ids is not None else [],
            pan_count=self._pans.count(ids),
            rating_count=self._ratings.count(ids),
            people=self._users.count_people(ids),
            standings=standings,
            places=places,
            top_rated=top_rated,
            most_used=most_used,
        )

    def _tonight(self, sessions: list[RaclottoSession]) -> tuple[list[Participant], list[Place]]:
        pans = self._pans.of_sessions([session.id for session in sessions])
        xp = {pan.id: self._levels.xp_for(pan) for pan in pans}
        members = {session.id: self._users.get_users_in_session(session.id) for session in sessions}
        users = self._users.by_ids(set().union(*members.values()) | {pan.user_id for pan in pans})
        hour = IngredientOfTheHour()
        places = []
        for session in sessions:
            own = [pan for pan in pans if pan.session_id == session.id]
            rated = [pan.rating for pan in own if pan.ratings]
            pick = hour.current(session)
            places.append(
                Place(
                    session=session,
                    pan_count=len(own),
                    people=len(members[session.id] | {pan.user_id for pan in own}),
                    xp=sum(xp[pan.id] for pan in own),
                    average_rating=sum(rated) / len(rated) if rated else None,
                    ingredient_of_the_hour=pick.ingredient if pick is not None else None,
                )
            )
        return rank_participants(users.values(), pans, xp), places

    def _ingredient_rankings(
        self, session_ids: list[int] | None
    ) -> tuple[list[tuple[NamedIngredient, float]], list[tuple[NamedIngredient, int]]]:
        pans_of: defaultdict[tuple[str | None, IngredientType], set[int]] = defaultdict(set)
        names: defaultdict[tuple[str | None, IngredientType], Counter[str | None]] = defaultdict(Counter)
        # The same name comes up in many pans.
        key_of, spelled = cache(same_name), cache(clean_name)
        for _, name, kind, pan_id in self._ingredients.pan_links(session_ids):
            cleaned = spelled(name) if name is not None else None
            key = (key_of(name), kind)
            pans_of[key].add(pan_id)
            names[key][cleaned] += 1
        # most_common keeps the first of equals, and the links come by ingredient id.
        merged = {key: NamedIngredient(names[key].most_common(1)[0][0], key[1]) for key in pans_of}

        totals = self._ratings.totals_by_pan(session_ids)
        averages = []
        for key, pan_ids in pans_of.items():
            rated = [totals[pan_id] for pan_id in pan_ids if pan_id in totals]
            if rated:
                averages.append((merged[key], sum(total for total, _ in rated) / sum(count for _, count in rated)))
        averages.sort(key=lambda entry: (-entry[1], _sort_name(entry[0])))
        uses = sorted(
            ((merged[key], len(pan_ids)) for key, pan_ids in pans_of.items()),
            key=lambda entry: (-entry[1], _sort_name(entry[0])),
        )
        return averages[:LIMIT], uses[:LIMIT]


def _sort_name(ingredient: NamedIngredient) -> str:
    return (ingredient.name or "").casefold()
