"""Golden pan: a promise of double XP for whoever rolls next after its finder.

    GoldenPan().waiting(session)      # the event nobody has claimed yet, or None
    GoldenPan().claim(session, user)  # True once: this user's roll is the golden one

It is the session's latest ``golden_pan`` event. The claim is written on the event instead of read from the
pans rolled since, so deleting the golden pan doesn't offer it again: its XP stays with its author. Until then
it waits, also over closing and reactivating the session. ``PanRoll`` claims it for a rolled pan and marks the
pan (``Pan.golden``), whose XP ``Levels`` doubles wherever it is counted. Changes are flushed with the roll.
"""

from back.src.entity.event import Event
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.event_data import GoldenPanData, read
from back.src.repository.event_repository import EventRepository

EVENT_TYPE = "golden_pan"


class GoldenPan:
    def __init__(self) -> None:
        self._events = EventRepository()

    def waiting(self, session: RaclottoSession) -> Event | None:
        event = self._events.latest(session.id, EVENT_TYPE)
        data = read(event, GoldenPanData) if event is not None else None
        return event if data is not None and "claimed_by_user_name" not in data else None

    def claim(self, session: RaclottoSession, user: User) -> bool:
        event = self.waiting(session)
        data = read(event, GoldenPanData) if event is not None else None
        # The finder's phone knows before anyone else's, so it is never theirs.
        if event is None or data is None or data["user_id"] == user.id:
            return False
        claimed: GoldenPanData = {**data, "claimed_by_user_name": user.name}
        # A new dict: SQLAlchemy doesn't see a change inside the old one.
        event.data = dict(claimed)
        return True
