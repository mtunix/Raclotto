"""Parties: sessions in different places, linked so they can be followed together.

    Parties().link(session, other)   # session joins other's party, or the two form one
    Parties().unlink(session)

A session belongs to at most one party (``RaclottoSession.party``). Linking joins whichever of the
two has no party to the other's; two sessions already in different parties are refused
(``PartyConflictError``), as is a session linked to itself. A party with fewer than two sessions
left is dissolved, after an unlink and when one of its sessions is deleted (``Sessions.delete``).
Closed sessions may be linked and stay in their party. Who may link is
``Permissions.link_sessions``; nothing here checks. Changes are flushed.
"""

from back.src.driver.database import db
from back.src.entity.party import Party
from back.src.entity.raclotto_session import RaclottoSession


class PartyConflictError(Exception):
    """The two sessions can't be linked: they are one, or already in different parties."""


class Parties:
    def link(self, session: RaclottoSession, other: RaclottoSession) -> Party:
        if session.id == other.id:
            raise PartyConflictError("A session can't be linked to itself")
        party = session.party or other.party
        if party is None:
            party = Party(sessions=[session, other])
            db.session.add(party)
        elif session.party is not None and other.party is not None and session.party is not other.party:
            raise PartyConflictError("Both sessions belong to other parties; unlink one first")
        else:
            for member in (session, other):
                if member.party is None:
                    party.sessions.append(member)
        db.session.flush()
        return party

    def unlink(self, session: RaclottoSession) -> None:
        party = session.party
        if party is None:
            return
        party.sessions.remove(session)
        if len(party.sessions) < 2:
            # Emptied first, so the session left behind no longer points at the deleted party.
            party.sessions.clear()
            db.session.delete(party)
        db.session.flush()
