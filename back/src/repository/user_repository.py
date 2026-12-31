from collections.abc import Collection, Iterable

from sqlalchemy import func, select, union
from sqlalchemy.orm import selectinload

from back.src.driver.database import db
from back.src.entity.pan import Pan
from back.src.entity.user import User, user_sessions
from back.src.repository.base_repository import BaseRepository


class UserRepository(BaseRepository[User]):
    """Repository for User entities."""

    def __init__(self) -> None:
        super().__init__(User)

    def by_email(self, email: str) -> User | None:
        return db.session.query(User).filter_by(email=email).first()

    def by_name(self, name: str) -> User | None:
        return db.session.query(User).filter_by(name=name).first()

    def names(self) -> list[tuple[int, str]]:
        """(user id, name) of every user, oldest first."""
        return [(row[0], row[1]) for row in db.session.query(User.id, User.name).order_by(User.id)]

    def emails(self) -> list[str]:
        return [email for (email,) in db.session.query(User.email) if email is not None]

    def any_admin(self) -> bool:
        return db.session.query(User).filter_by(is_admin=True).first() is not None

    def admins(self) -> list[User]:
        return db.session.query(User).filter_by(is_admin=True).order_by(User.id).all()

    def all_by_name(self) -> list[User]:
        return db.session.query(User).order_by(func.lower(User.name)).all()

    def by_ids(self, ids: Iterable[int]) -> dict[int, User]:
        """The users with these ids, loaded together and keyed by id; unknown ids are left out."""
        wanted = set(ids)
        if not wanted:
            return {}
        return {user.id: user for user in db.session.query(User).filter(User.id.in_(wanted))}

    def eaters(self, ids: Iterable[int]) -> dict[int, User]:
        """``by_ids`` with all that ``Diet.of`` reads, which would otherwise ask again for each of them."""
        wanted = set(ids)
        if not wanted:
            return {}
        query = db.session.query(User).options(selectinload(User.left_out)).filter(User.id.in_(wanted))
        return {user.id: user for user in query}

    def by_email_or_name(self, identifier: str) -> User | None:
        """The one account it stands for. Nobody checks an email, so one that looks like none never beats a name."""
        if "@" in identifier:
            return self.by_email(identifier) or self.by_name(identifier)
        return self.by_name(identifier) or self.by_email(identifier)

    def get_users_in_session(self, session_id: int) -> set[int]:
        return {
            row[0] for row in db.session.query(user_sessions.c.user_id).filter(user_sessions.c.session_id == session_id)
        }

    def seated_in(self, session_id: int) -> list[User]:
        """The session's members without a phone, by name."""
        query = db.session.query(User).join(user_sessions, User.id == user_sessions.c.user_id)
        return query.filter(user_sessions.c.session_id == session_id, User.seated).order_by(User.name).all()

    def members_of(self, session_ids: Collection[int]) -> set[int]:
        """The ids of the users who joined any of these sessions."""
        rows = db.session.execute(
            select(user_sessions.c.user_id).where(user_sessions.c.session_id.in_(session_ids)).distinct()
        )
        return {user_id for (user_id,) in rows}

    def count_people(self, session_ids: Collection[int] | None) -> int:
        """How many users joined or rolled in these sessions, or in any (None)."""
        members = select(user_sessions.c.user_id.label("user_id"))
        authors = select(Pan.user_id.label("user_id"))
        if session_ids is not None:
            members = members.where(user_sessions.c.session_id.in_(session_ids))
            authors = authors.where(Pan.session_id.in_(session_ids))
        people = union(members, authors).subquery()
        return int(db.session.execute(select(func.count()).select_from(people)).scalar_one())
