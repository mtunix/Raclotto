"""Cheers: one table of a party calls a greeting over to another (ADR 0030).

    Cheers().send(sender, session, other, "enjoy_your_meal")   # CheerError

It is one of a few greetings the app has the words for, so nobody can write anything to another table. The other
table hears it as the event ``cheer``, which names who sent it and from where; it earns nothing. Both sessions have
to be active and in the same party. Who may is ``Permissions.cheer``, how often ``CheerLimit``.
"""

from back.src.entity.event import Event
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.event_data import CheerData, Greeting
from back.src.interactor.events import Events
from back.src.interactor.sessions import refuse_if_closed


class CheerError(Exception):
    """The other session is no other one of this session's party, or not any more."""


class Cheers:
    def __init__(self, events: Events | None = None):
        self._events = events or Events()

    def send(self, sender: User, session: RaclottoSession, other: RaclottoSession, greeting: Greeting) -> Event:
        if session.party is None or other not in session.party.sessions or other is session:
            raise CheerError("The other session is not in this one's party")
        for each in (session, other):
            refuse_if_closed(each)
        data = CheerData(greeting=greeting, user_name=sender.name, session_name=session.name)
        return self._events.announce(other, "cheer", f"{sender.name} from {session.name}: {greeting}", data)
