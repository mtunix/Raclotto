"""Accounts: invite someone, register with an invite, join a session as a guest, and create users.

    invite = Accounts().invite(creator, valid_days=7)
    invite = Accounts().usable_invite(token)
    user = Accounts().register(token, name, email, password, picture, {"nuts": False})
    user, session = Accounts().join_as_guest(join_code, name, picture, {"nuts": False}, join_id)
    user = Accounts().seat(manager, session, name, {"meat": True, "nuts": False, ...})
    Accounts().claim(guest, password, email)
    user = Accounts().sign_in(name_or_email, password)
    Accounts().revoke(creator, invite_id)
    admin = Accounts().create_user(name, email, password, is_admin=True)
    Accounts().update_profile(user, {"name": "Ana", "vegan": True, "profile_picture": None})
    Accounts().change_password(user, current, new)
    Accounts().set_admin(user, is_admin=True)

An invite is usable by whoever has its link until it is used or expires. Only its creator can
revoke it, until it is used. A session's join code makes anyone a guest member of that session
while it is active (``refuse_if_closed``): an account without a password, so it can't sign in
again until its owner claims it by setting one. A join whose answer got lost is asked for again by
its id and gets the same guest (ADR 0021). Whoever manages a session seats somebody without a
phone: a guest member nobody gets a token for, so only a round rolls for them (``Rounds``). Seating the same
person again, there or at another of the manager's sessions, states their diet anew (ADR 0018). A new
user starts at the lowest level, with the diet they chose from the first moment on, so no roll
serves them what they avoid, and their first picture is the one generation starts from. A profile
change keeps the diet normalized, puts a new picture into the history and wears only the card frame
options ``CardFrames`` unlocks. Names come here cleaned (``clean_name``), emails as typed, and are stored
cleaned too. One stored before that is taken for what it would be today, while its owner signs in with
what they always typed. The endpoint commits the request's transaction (ADR 0008).
Changing the password bumps the user's token version, which signs out every other device.
"""

from collections.abc import Mapping
from enum import Enum
from hashlib import sha256
from hmac import compare_digest
from typing import Any

from back.src.auth.password import hash_password, verify_password
from back.src.driver.database import commit_before_slow_work, db
from back.src.entity.invite_token import InviteToken
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.card_frames import CardFrames
from back.src.interactor.clean_picture import CleanPicture
from back.src.interactor.diet import Diet
from back.src.interactor.levels import Levels
from back.src.interactor.names import clean_name
from back.src.interactor.permissions import Permissions
from back.src.interactor.profile_pictures import ProfilePictures
from back.src.interactor.sessions import Sessions, refuse_if_closed
from back.src.repository.invite_token_repository import InviteTokenRepository
from back.src.repository.session_repository import SessionRepository
from back.src.repository.user_repository import UserRepository

# No name in a request and no email address is longer.
LONGEST_SIGN_IN_NAME = 320


def _tidy(name_or_email: str) -> str:
    """It cleaned, unless it is too long to be anybody's: cleaning takes the longer, the longer a stranger's text."""
    return clean_name(name_or_email) if len(name_or_email) <= LONGEST_SIGN_IN_NAME else name_or_email


def _hashed(join_id: str) -> str:
    return sha256(join_id.encode()).hexdigest()


class AccountError(Exception):
    """No account change. ``kind`` says why."""

    class Kind(Enum):
        UNKNOWN_INVITE = "unknown_invite"
        # Used or expired.
        SPENT_INVITE = "spent_invite"
        UNKNOWN_JOIN_CODE = "unknown_join_code"
        # Claiming an account that has a password already.
        NOT_A_GUEST = "not_a_guest"
        TAKEN = "taken"
        # Seating: the name of a seated guest this manager may change; they have to say it is the same person.
        SEATED_BEFORE = "seated_before"
        # Revoking: someone else's invite is reported as unknown.
        USED_INVITE = "used_invite"
        WRONG_PASSWORD = "wrong_password"
        # Signing in: an unknown account and a wrong password alike.
        BAD_CREDENTIALS = "bad_credentials"

    def __init__(self, kind: Kind):
        super().__init__(kind.value)
        self.kind = kind


class Accounts:
    def __init__(
        self,
        pictures: ProfilePictures | None = None,
        sessions: Sessions | None = None,
        frames: CardFrames | None = None,
    ):
        self._pictures = pictures or ProfilePictures()
        self._sessions = sessions or Sessions()
        self._frames = frames or CardFrames()
        self._invites = InviteTokenRepository()
        self._session_records = SessionRepository()
        self._users = UserRepository()

    def invite(self, creator: User, valid_days: int) -> InviteToken:
        invite = InviteToken(
            token=InviteToken.generate_token(),
            created_by_user_id=creator.id,
            expires_at=InviteToken.create_expiration_date(valid_days),
        )
        db.session.add(invite)
        db.session.flush()
        return invite

    def usable_invite(self, token: str) -> InviteToken:
        invite = self._invites.by_token(token)
        if invite is None:
            raise AccountError(AccountError.Kind.UNKNOWN_INVITE)
        if not invite.is_valid():
            raise AccountError(AccountError.Kind.SPENT_INVITE)
        return invite

    def register(
        self,
        token: str,
        name: str,
        email: str | None,
        password: str,
        picture: str | None,
        diet: Mapping[str, bool] | None = None,
    ) -> User:
        """A new user with ``picture``, if any, and the diet flags given; the invite is used up."""
        self.usable_invite(token)
        clean = self._cleaned(picture)
        # Again: it may have been used up while the picture was cleaned.
        invite = self.usable_invite(token)
        user = self.create_user(name, email, password)
        self.update_profile(user, dict(diet or {}))
        if clean is not None:
            self._pictures.add(user, clean)
        invite.mark_as_used()
        return user

    def joinable_session(self, join_code: str) -> RaclottoSession:
        """The session ``join_code`` opens, whether or not it is still active."""
        session = self._session_records.by_join_code(join_code)
        if session is None:
            raise AccountError(AccountError.Kind.UNKNOWN_JOIN_CODE)
        return session

    def join_as_guest(
        self,
        join_code: str,
        name: str,
        picture: str | None,
        diet: Mapping[str, bool] | None = None,
        join_id: str | None = None,
    ) -> tuple[User, RaclottoSession]:
        """A new guest, already a member of the active session ``join_code`` opens.

        ``join_id`` is made up by the guest's device: joining again with it and the same name, because the answer
        got lost, is the same guest with the diet stated now.
        """
        session = self.joinable_session(join_code)
        refuse_if_closed(session)
        joined = self._joined_with(name, join_id)
        if joined is not None:
            self.update_profile(joined, dict(diet or {}))
            self._sessions.join(joined, session)
            return joined, session
        clean = self._cleaned(picture)
        # Again: it may have been closed while the picture was cleaned.
        session = self.joinable_session(join_code)
        refuse_if_closed(session)
        user = self.create_user(name, None, None)
        user.join_id_hash = _hashed(join_id) if join_id is not None else None
        self.update_profile(user, dict(diet or {}))
        if clean is not None:
            self._pictures.add(user, clean)
        self._sessions.join(user, session)
        return user, session

    def _joined_with(self, name: str, join_id: str | None) -> User | None:
        """The guest of this name if ``join_id`` is theirs; nobody once they have a password."""
        if join_id is None:
            return None
        for guest in self._namesakes(name):
            if guest.password is None and guest.join_id_hash and compare_digest(guest.join_id_hash, _hashed(join_id)):
                return guest
        return None

    def seat(
        self,
        manager: User,
        session: RaclottoSession,
        name: str,
        diet: Mapping[str, bool],
        same_person: bool = False,
    ) -> User:
        """A guest without a phone, a member of the active session, with ``diet``, which states every flag.

        Somebody seated before whom ``manager`` may change is only touched with ``same_person``: two people of one
        name must not get each other's diet. Then ``diet`` replaces theirs.
        """
        refuse_if_closed(session)
        permissions = Permissions(manager)
        guest = next((guest for guest in self._namesakes(name) if permissions.may_change_guest(guest)), None)
        if guest is None:
            guest = self.create_user(name, None, None)
            guest.seated = True
            guest.language = manager.language
        elif not same_person:
            raise AccountError(AccountError.Kind.SEATED_BEFORE)
        self.update_profile(guest, {**diet, "allergen_notice_due": False})
        self._sessions.join(guest, session)
        return guest

    def claim(self, user: User, password: str, email: str | None) -> None:
        """Keep a guest's account: with a password (and an email, if given) it can sign in again."""
        if user.password is not None:
            raise AccountError(AccountError.Kind.NOT_A_GUEST)
        email = _tidy(email) if email else None
        if email and self._email_taken(email, user.name):
            raise AccountError(AccountError.Kind.TAKEN)
        user.password = hash_password(password)
        user.email = email or None
        db.session.flush()

    def sign_in(self, name_or_email: str, password: str) -> User:
        """The account named by its name or email, if ``password`` is its; an unknown one takes as long to refuse."""
        user = self._users.by_email_or_name(self.looked_up_as(name_or_email))
        if not verify_password(password, user.password if user else None) or user is None:
            raise AccountError(AccountError.Kind.BAD_CREDENTIALS)
        return user

    def looked_up_as(self, name_or_email: str) -> str:
        """The spelling `sign_in` looks for: what was typed if an account from before names were cleaned has it, else
        that cleaned."""
        tidy = _tidy(name_or_email)
        if tidy != name_or_email and self._users.by_email_or_name(name_or_email) is not None:
            return name_or_email
        return tidy

    def sign_in_names(self, user: User) -> list[str]:
        """Their name and email, but for one that signs in somebody else."""
        own = [name for name in (user.name, user.email) if name]
        return [name for name in own if self._users.by_email_or_name(name) is user]

    def revoke(self, creator: User, invite_id: int) -> None:
        invite = self._invites.by_id(invite_id)
        if invite is None or invite.created_by_user_id != creator.id:
            raise AccountError(AccountError.Kind.UNKNOWN_INVITE)
        if invite.is_used:
            raise AccountError(AccountError.Kind.USED_INVITE)
        db.session.delete(invite)
        db.session.flush()

    def update_profile(self, user: User, changes: dict[str, Any]) -> None:
        """Set the given profile fields; a ``profile_picture`` among them, None included, replaces the picture.

        Raises ``FrameLocked``, changing nothing, for a card frame option the user may not wear, and
        ``AccountError`` for another user's name.
        """
        picture = self._cleaned(changes.get("profile_picture"))
        self._frames.refuse_locked(user, changes)
        name = changes.get("name", user.name)
        if name != user.name and any(namesake is not user for namesake in self._namesakes(name)):
            raise AccountError(AccountError.Kind.TAKEN)
        for field, value in changes.items():
            if field != "profile_picture":
                setattr(user, field, value)
        Diet.of(user).apply_to(user)
        if "profile_picture" in changes:
            self._pictures.add(user, picture)
        db.session.flush()

    def _cleaned(self, picture: str | None) -> CleanPicture | None:
        """Comes before any change: it takes a while, so it ends the transaction, whose write lock others need."""
        if not picture:
            return None
        commit_before_slow_work()
        return self._pictures.clean(picture)

    def change_password(self, user: User, current: str, new: str) -> None:
        # A guest has no password to change; claiming the account sets the first one.
        if not verify_password(current, user.password):
            raise AccountError(AccountError.Kind.WRONG_PASSWORD)
        user.password = hash_password(new)
        user.token_version += 1
        db.session.flush()

    def _email_taken(self, email: str, name: str) -> bool:
        """Whether signing in with it could mean anybody but the account called ``name``."""
        if any(email in (stored, _tidy(stored)) for stored in self._users.emails()):
            return True
        return any(user.name != name for user in self._namesakes(email))

    def _namesakes(self, name: str) -> list[User]:
        """The user of this cleaned name, then those whose name, stored before that, cleans to it, oldest first."""
        ids = [user_id for user_id, stored in self._users.names() if name in (stored, _tidy(stored))]
        return sorted(self._users.by_ids(ids).values(), key=lambda user: (user.name != name, user.id))

    def set_admin(self, user: User, is_admin: bool) -> None:
        """Whether ``user`` is an admin; who may change it is ``Permissions.change_admin``."""
        user.is_admin = is_admin
        db.session.flush()

    def create_user(self, name: str, email: str | None, password: str | None, is_admin: bool = False) -> User:
        """A new user; without a password, a guest."""
        email = _tidy(email) if email else None
        if (email and self._email_taken(email, name)) or self._namesakes(name):
            raise AccountError(AccountError.Kind.TAKEN)
        first_level = Levels().starting()
        user = User(
            name=name,
            email=email or None,
            password=hash_password(password) if password is not None else None,
            experience_points=0,
            level_id=first_level.id if first_level else None,
            is_admin=is_admin,
        )
        db.session.add(user)
        db.session.flush()
        return user
