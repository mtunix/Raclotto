"""Preparation types: add one to a session or as a default, and delete a session's own.

    prep_type = PreparationTypes().add("Grilled", session)   # None: a default type
    PreparationTypes().delete(prep_type)

A default type belongs to every session and stays: deleting one raises ``DefaultPreparationType``.
A closed session's own types stay as they are (``ClosedSessionError``).
Who may add a default is ``Permissions.change_global``; nothing here checks. The endpoint commits
the request's transaction (ADR 0008).
"""

from back.src.driver.database import db
from back.src.entity.preparation_type import PreparationType
from back.src.entity.raclotto_session import RaclottoSession
from back.src.interactor.sessions import refuse_if_closed


class DefaultPreparationType(Exception):
    """Default preparation types can't be deleted."""


class PreparationTypes:
    def add(self, name: str, session: RaclottoSession | None) -> PreparationType:
        if session is not None:
            refuse_if_closed(session)
        prep_type = PreparationType(name=name, session_id=session.id if session else None)
        db.session.add(prep_type)
        db.session.flush()
        return prep_type

    def delete(self, prep_type: PreparationType) -> None:
        if prep_type.session_id is None:
            raise DefaultPreparationType(prep_type.id)
        refuse_if_closed(db.session.get_one(RaclottoSession, prep_type.session_id))
        db.session.delete(prep_type)
        db.session.flush()
