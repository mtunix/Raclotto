"""Permissions: who may change what.

    Permissions(user).manage_session(session)   # rename, close, reactivate, unlink from its party, see its members
    Permissions(user).delete_session(session)
    Permissions(user).appoint_co_hosts(session)
    Permissions(user).dismiss_co_host(session, other)   # somebody else, or step down oneself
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
else's pan, which takes its ratings with it. The creator or an admin may let members manage the session too: such
a co-host may do all that managing it covers, but not delete it or choose co-hosts (ADR 0029). So "manages" means
creator, co-host or admin, and whatever else managing a session should allow asks ``manage_session`` or
``may_manage_session``, never who created it. Only a pan's author adds a photo to it, but whoever may manage
the session may remove it, so someone in the picture has a person to ask. Whoever manages a session also rolls
a round for its members and seats people without a phone (ADR 0018); nobody else makes a pan for another
person. They run its bingo game too; everybody may ask for a card. A greeting to another table of the party is
in the name of one's own, so only its members send one, and no admin from outside (ADR 0030). A seated guest can't
change their own diet, so whoever manages one of their sessions may; nobody changes the diet of anyone with a phone. A
session without a creator can only be managed by admins and the co-hosts they choose; linking two sessions into a
party takes managing both, and configuring a party's shared events managing every session in it. A session's join code
lets anyone join it as a guest, so only its members (its creator joins as they create it) and admins see it. An admin
grants and revokes admin for anyone but themselves, so whoever revokes stays an admin and the last admin can't be
lost. A guest may not invite anyone or generate pictures until they claim their account. Everything else, rolling,
rating and a session's ingredients and preparation types, is open to every signed-in user.
Whoever manages a session pairs the screens that show its dashboard, too. ``Permissions(display)`` is for what such a
screen is answered: it is nobody, so it may do nothing, whoever paired it, and only sees its session's join code, for
everybody at the table (ADR 0026).
Each check raises ``Forbidden``; the ``may_*`` twins answer without raising. What sessions the user is in and co-hosts
is asked once, for any number of answers: make a new one for each request, and after a change to that.
"""

from functools import cached_property

from back.src.entity.display import Display
from back.src.entity.pan import Pan
from back.src.entity.party import Party
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.repository.session_repository import SessionRepository


class Forbidden(Exception):
    """The user may not make this change."""


class Permissions:
    def __init__(self, asking: User | Display, sessions: SessionRepository | None = None):
        # Two of them, so that a display never passes for the user with its number. Ask `_is`, not for an id: also a
        # session without a creator and a pan without an author have none.
        self._user = None if isinstance(asking, Display) else asking
        self._display = asking if isinstance(asking, Display) else None
        self._sessions = sessions or SessionRepository()

    def _is(self, user_id: int | None) -> bool:
        return self._user is not None and self._user.id == user_id

    @property
    def _is_admin(self) -> bool:
        return self._user is not None and self._user.is_admin

    @property
    def _has_password(self) -> bool:
        return self._user is not None and self._user.password is not None

    @cached_property
    def _memberships(self) -> dict[int, bool]:
        """Whether the user is a co-host, by the id of each session they are in."""
        return self._sessions.memberships_of(self._user.id) if self._user is not None else {}

    def _owns(self, session: RaclottoSession) -> bool:
        return self._is_admin or self._is(session.created_by_user_id)

    def may_manage_session(self, session: RaclottoSession) -> bool:
        return self._owns(session) or self._memberships.get(session.id, False)

    def may_delete_session(self, session: RaclottoSession) -> bool:
        return self._owns(session)

    def may_appoint_co_hosts(self, session: RaclottoSession) -> bool:
        return self._owns(session)

    def may_dismiss_co_host(self, session: RaclottoSession, co_host: User) -> bool:
        return self._owns(session) or self._is(co_host.id)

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

    def may_cheer(self, session: RaclottoSession) -> bool:
        return session.id in self._memberships

    def may_link_sessions(self, session: RaclottoSession, other: RaclottoSession) -> bool:
        return self.may_manage_session(session) and self.may_manage_session(other)

    def may_manage_party(self, party: Party) -> bool:
        return all(self.may_manage_session(session) for session in party.sessions)

    def may_share_join_link(self, session: RaclottoSession) -> bool:
        if self._display is not None:
            return self._display.session_id == session.id
        return self.may_manage_session(session) or session.id in self._memberships

    def may_rename_pan(self, pan: Pan) -> bool:
        return self._is_admin or self._is(pan.user_id)

    def may_delete_pan(self, pan: Pan) -> bool:
        return self._is(pan.user_id)

    def may_photograph_pan(self, pan: Pan) -> bool:
        return self._is(pan.user_id)

    def may_remove_photo(self, pan: Pan) -> bool:
        return self.may_photograph_pan(pan) or self.may_manage_session(pan.session)

    def may_change_global(self) -> bool:
        return self._is_admin

    def may_invite(self) -> bool:
        return self._has_password

    def may_generate_picture(self) -> bool:
        return self._has_password

    def may_manage_admins(self) -> bool:
        return self._is_admin

    def may_change_admin(self, user: User) -> bool:
        return self._is_admin and not self._is(user.id)

    def manage_session(self, session: RaclottoSession) -> None:
        if not self.may_manage_session(session):
            raise Forbidden("Only whoever manages the session may change it")

    def delete_session(self, session: RaclottoSession) -> None:
        if not self.may_delete_session(session):
            raise Forbidden("Only the session's creator or an admin may delete it")

    def appoint_co_hosts(self, session: RaclottoSession) -> None:
        if not self.may_appoint_co_hosts(session):
            raise Forbidden("Only the session's creator or an admin may choose its co-hosts")

    def dismiss_co_host(self, session: RaclottoSession, co_host: User) -> None:
        if not self.may_dismiss_co_host(session, co_host):
            raise Forbidden("Only the session's creator or an admin may dismiss somebody else")

    def roll_round(self, session: RaclottoSession) -> None:
        if not self.may_roll_round(session):
            raise Forbidden("Only whoever manages the session may roll for its members")

    def seat_guest(self, session: RaclottoSession) -> None:
        if not self.may_seat_guest(session):
            raise Forbidden("Only whoever manages the session may seat a guest")

    def run_bingo(self, session: RaclottoSession) -> None:
        if not self.may_run_bingo(session):
            raise Forbidden("Only whoever manages the session may run its bingo game")

    def cheer(self, session: RaclottoSession) -> None:
        """Send a greeting from this session to another of its party."""
        if not self.may_cheer(session):
            raise Forbidden("Only a member of the session may greet another in its name")

    def manage_displays(self, session: RaclottoSession) -> None:
        if not self.may_manage_displays(session):
            raise Forbidden("Only whoever manages the session may pair its screens")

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
            raise Forbidden("Only the pan's author or whoever manages its session may remove its photo")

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
