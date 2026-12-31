"""Permissions: who may change what.

    Permissions(user).manage_session(session)   # rename, close, reactivate, delete, unlink from its party
    Permissions(user).roll_round(session)       # roll a pan for each member they tick
    Permissions(user).run_bingo(session)        # start a bingo game, see and print everybody's card
    Permissions(user).manage_displays(session)  # pair a screen, see and unpair the paired ones
    Permissions(user).seat_guest(session)       # add somebody without a phone
    Permissions(user).may_change_guest(guest)   # state the diet of one of them anew
    Permissions(user).link_sessions(session, other)
    Permissions(user).manage_party(party)       # configure its shared events
    Permissions(user).may_share_join_link(session)
    Permissions(user).rename_pan(pan)
    Permissions(user).delete_pan(pan)
    Permissions(user).photograph_pan(pan)       # add its photo or replace it
    Permissions(user).remove_photo(pan)
    Permissions(user).change_global()           # global event configs, default preparation types
    Permissions(user).invite()                  # issue an invite
    Permissions(user).generate_picture()        # generate a picture with the image model
    Permissions(user).manage_admins()           # see who is an admin
    Permissions(user).change_admin(other)       # grant or revoke admin

A session belongs to its creator and a pan to its author; admins may do all of it, except delete someone
else's pan, which takes its ratings with it. Only a pan's author adds a photo to it, but whoever may manage
the session may remove it, so someone in the picture has a person to ask. Whoever manages a session also rolls
a round for its members and seats people without a phone (ADR 0018); nobody else makes a pan for another
person. They run its bingo game too; everybody may ask for a card. A seated guest can't change their own diet,
so whoever manages one of their sessions may; nobody changes the diet of anyone with a phone. A session
without a creator can only be managed by admins; linking two sessions into a party takes managing both, and
configuring a party's shared events managing every session in it. A session's join code lets anyone join it as
a guest, so only its members (its creator joins as they create it) and admins see it. An admin grants and
revokes admin for anyone but themselves, so whoever revokes stays an admin and the last admin can't be lost. A
guest may not invite anyone or generate pictures until they claim their account. Everything else, rolling,
rating and a session's ingredients and preparation types, is open to every signed-in user.
Whoever manages a session pairs the screens that show its dashboard, too (ADR 0026).
Each check raises ``Forbidden``; the ``may_*`` twins answer without raising.
"""

from back.src.entity.pan import Pan
from back.src.entity.party import Party
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.repository.session_repository import SessionRepository


class Forbidden(Exception):
    """The user may not make this change."""


class Permissions:
    def __init__(self, user: User):
        self._user = user
        self._sessions = SessionRepository()

    def may_manage_session(self, session: RaclottoSession) -> bool:
        return self._user.is_admin or session.created_by_user_id == self._user.id

    def may_roll_round(self, session: RaclottoSession) -> bool:
        return self.may_manage_session(session)

    def may_seat_guest(self, session: RaclottoSession) -> bool:
        return self.may_manage_session(session)

    def may_run_bingo(self, session: RaclottoSession) -> bool:
        return self.may_manage_session(session)

    def may_manage_displays(self, session: RaclottoSession) -> bool:
        return self.may_manage_session(session)

    def may_change_guest(self, guest: User) -> bool:
        return guest.seated and any(self.may_manage_session(session) for session in guest.sessions)

    def may_link_sessions(self, session: RaclottoSession, other: RaclottoSession) -> bool:
        return self.may_manage_session(session) and self.may_manage_session(other)

    def may_manage_party(self, party: Party) -> bool:
        return all(self.may_manage_session(session) for session in party.sessions)

    def may_share_join_link(self, session: RaclottoSession) -> bool:
        return self.may_manage_session(session) or self._sessions.is_member(self._user.id, session.id)

    def may_rename_pan(self, pan: Pan) -> bool:
        return self._user.is_admin or pan.user_id == self._user.id

    def may_delete_pan(self, pan: Pan) -> bool:
        return pan.user_id == self._user.id

    def may_photograph_pan(self, pan: Pan) -> bool:
        return pan.user_id == self._user.id

    def may_remove_photo(self, pan: Pan) -> bool:
        return self.may_photograph_pan(pan) or self.may_manage_session(pan.session)

    def may_change_global(self) -> bool:
        return self._user.is_admin

    def may_invite(self) -> bool:
        return self._user.password is not None

    def may_generate_picture(self) -> bool:
        return self._user.password is not None

    def may_manage_admins(self) -> bool:
        return self._user.is_admin

    def may_change_admin(self, user: User) -> bool:
        return self._user.is_admin and user.id != self._user.id

    def manage_session(self, session: RaclottoSession) -> None:
        if not self.may_manage_session(session):
            raise Forbidden("Only the session's creator or an admin may change it")

    def roll_round(self, session: RaclottoSession) -> None:
        if not self.may_roll_round(session):
            raise Forbidden("Only the session's creator or an admin may roll for its members")

    def seat_guest(self, session: RaclottoSession) -> None:
        if not self.may_seat_guest(session):
            raise Forbidden("Only the session's creator or an admin may seat a guest")

    def run_bingo(self, session: RaclottoSession) -> None:
        if not self.may_run_bingo(session):
            raise Forbidden("Only the session's creator or an admin may run its bingo game")

    def manage_displays(self, session: RaclottoSession) -> None:
        if not self.may_manage_displays(session):
            raise Forbidden("Only the session's creator or an admin may pair its screens")

    def link_sessions(self, session: RaclottoSession, other: RaclottoSession) -> None:
        if not self.may_link_sessions(session, other):
            raise Forbidden("Only whoever may manage both sessions may link them")

    def manage_party(self, party: Party) -> None:
        if not self.may_manage_party(party):
            raise Forbidden("Only whoever may manage every session of the party may change it")

    def rename_pan(self, pan: Pan) -> None:
        if not self.may_rename_pan(pan):
            raise Forbidden("Only the pan's author or an admin may rename it")

    def delete_pan(self, pan: Pan) -> None:
        if not self.may_delete_pan(pan):
            raise Forbidden("Only the pan's author may delete it")

    def photograph_pan(self, pan: Pan) -> None:
        if not self.may_photograph_pan(pan):
            raise Forbidden("Only the pan's author may add a photo to it")

    def remove_photo(self, pan: Pan) -> None:
        if not self.may_remove_photo(pan):
            raise Forbidden("Only the pan's author, its session's creator or an admin may remove its photo")

    def change_global(self) -> None:
        if not self.may_change_global():
            raise Forbidden("Only an admin may change the global settings")

    def invite(self) -> None:
        if not self.may_invite():
            raise Forbidden("A guest may invite no one until they keep their account")

    def generate_picture(self) -> None:
        if not self.may_generate_picture():
            raise Forbidden("A guest may generate no pictures until they keep their account")

    def manage_admins(self) -> None:
        if not self.may_manage_admins():
            raise Forbidden("Only an admin may see who is an admin")

    def change_admin(self, user: User) -> None:
        if not self.may_change_admin(user):
            raise Forbidden("Only another admin may grant or revoke a user's admin")
