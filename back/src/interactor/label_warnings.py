"""Label warnings: tell people that something in their pan turned out to contain an allergen they avoid.

    LabelWarnings().allergens_added(session, {ingredient: ("egg", "nuts")})

Whoever got a pan with the ingredient in the last ``RECENT`` is warned, by an event only they see (ADR 0019): its
author, and somebody a trade told to take food from it, whether or not they did. For somebody without a phone
the session's creator and every co-host are, since any of them may be the one without theirs at hand (ADR 0029), or,
if it has none of them, every admin: they may state that guest's diet anyway. ``Diet`` says what each avoids. An
allergen taken off again takes no warning back: whoever reads it looks at the package themselves.
"""

from collections.abc import Callable, Collection, Mapping
from datetime import UTC, datetime, timedelta

from back.src.driver.clock import as_utc, utc_now
from back.src.entity.ingredient import Ingredient
from back.src.entity.pan import Pan
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.diet import Diet
from back.src.interactor.event_data import AllergenAddedData
from back.src.interactor.event_evaluators.trades import told_to_take_from
from back.src.interactor.events import Events
from back.src.repository.pan_repository import PanRepository
from back.src.repository.session_repository import SessionRepository
from back.src.repository.user_repository import UserRepository

# Not an ``EventType``, since no config switches it off.
EVENT_TYPE = "allergen_added"
# Longer than a pan is eaten, since whoever has eaten it wants to know as well.
RECENT = timedelta(hours=3)


class LabelWarnings:
    def __init__(self, clock: Callable[[], datetime] = utc_now):
        self._clock = clock
        self._events = Events()
        self._pans = PanRepository()
        self._sessions = SessionRepository()
        self._users = UserRepository()

    def allergens_added(self, session: RaclottoSession, added: Mapping[Ingredient, Collection[str]]) -> None:
        if not any(added.values()):
            return
        newest: dict[tuple[Ingredient, int], Pan] = {}
        for pan in self._recent_pans(session):
            affected = [ingredient for ingredient in pan.ingredients if added.get(ingredient)]
            if not affected:
                continue
            for user_id in {pan.user_id} | told_to_take_from(pan):
                for ingredient in affected:
                    newest.setdefault((ingredient, user_id), pan)
        eaters = self._users.eaters(user_id for _, user_id in newest)
        for (ingredient, user_id), pan in newest.items():
            if user_id in eaters:
                self._warn(session, eaters[user_id], ingredient, added[ingredient], pan)

    def _recent_pans(self, session: RaclottoSession) -> list[Pan]:
        """Newest first."""
        now = self._clock()
        local = now.replace(tzinfo=UTC).astimezone().replace(tzinfo=None)
        # Pans have local times, which jump by an hour twice a year.
        hour = timedelta(hours=1)
        around = self._pans.rolled_between([session.id], local - RECENT - hour, local + hour)
        return [pan for pan in around if as_utc(pan.timestamp.replace(fold=1)) >= now - RECENT]

    def _warn(
        self, session: RaclottoSession, eater: User, ingredient: Ingredient, added: Collection[str], pan: Pan
    ) -> None:
        allergens = Diet.of(eater).avoided_among(added)
        if not allergens:
            return
        data = AllergenAddedData(ingredient_name=ingredient.name, allergens=list(allergens), pan_name=pan.name)
        if eater.seated:
            data["eater_name"] = eater.name
        for reader in self._readers(session, eater):
            self._events.announce(
                session,
                EVENT_TYPE,
                "An ingredient of a pan was marked with an allergen its eater avoids.",
                data,
                reader,
            )

    def _readers(self, session: RaclottoSession, eater: User) -> list[User]:
        if not eater.seated:
            return [eater]
        ids = self._sessions.co_hosts_of(session.id)
        if session.created_by_user_id is not None:
            ids.add(session.created_by_user_id)
        return list(self._users.by_ids(ids).values()) or self._users.admins()
