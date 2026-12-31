from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Table, false, select, true
from sqlalchemy.orm import Mapped, column_property, mapped_column, relationship

from back.src.driver.database import Base
from back.src.entity.profile_picture_history import ProfilePictureHistory

if TYPE_CHECKING:
    from back.src.entity.achievement import Achievement
    from back.src.entity.bingo_card import BingoCard
    from back.src.entity.display import Display
    from back.src.entity.event import Event
    from back.src.entity.left_out_ingredient import LeftOutIngredient
    from back.src.entity.level import Level
    from back.src.entity.raclotto_session import RaclottoSession
    from back.src.entity.user_achievement_progress import UserAchievementProgress


user_sessions = Table(
    "user_sessions",
    Base.metadata,
    Column("user_id", ForeignKey("user.id"), primary_key=True, nullable=False),
    Column("session_id", ForeignKey("session.id"), primary_key=True, nullable=False),
    Column("joined_at", DateTime, nullable=False, default=datetime.now),
    # In UTC; null: never. Their pans rolled before stay out of trades (``event_evaluators/trades.py``).
    Column("last_pan_deleted_at", DateTime),
    # Manages the session too, without having created it (ADR 0029); never a seated guest.
    Column("co_host", Boolean, nullable=False, default=False, server_default=false()),
)

user_achievements = Table(
    "user_achievements",
    Base.metadata,
    Column("user_id", ForeignKey("user.id"), primary_key=True, nullable=False),
    Column("achievement_id", ForeignKey("achievement.id"), primary_key=True, nullable=False),
)

user_event_dismissals = Table(
    "user_event_dismissals",
    Base.metadata,
    Column("user_id", ForeignKey("user.id"), primary_key=True, nullable=False),
    Column("event_id", ForeignKey("event.id"), primary_key=True, nullable=False),
)


class User(Base):
    __tablename__ = "user"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(unique=True)
    email: Mapped[str | None] = mapped_column(unique=True)
    # None for a guest, who signed in through a session's join link and can't sign in again.
    password: Mapped[str | None]
    # Of the id a guest's device joined with, which gets it this guest again (``Accounts.join_as_guest``).
    join_id_hash: Mapped[str | None]
    # Added to a session by whoever manages it, without a phone (``Accounts.seat``). A guest with a phone isn't one.
    seated: Mapped[bool] = mapped_column(default=False, server_default=false())

    # Refers to what a user wants to eat
    # Having a flag set false means that the user does not want to eat this
    meat: Mapped[bool] = mapped_column(default=False)
    vegetarian: Mapped[bool] = mapped_column(default=True)
    vegan: Mapped[bool] = mapped_column(default=True)
    fish: Mapped[bool] = mapped_column(default=False)
    histamine: Mapped[bool] = mapped_column(default=True)
    fructose: Mapped[bool] = mapped_column(default=True)
    lactose: Mapped[bool] = mapped_column(default=True)
    gluten: Mapped[bool] = mapped_column(default=True)
    nuts: Mapped[bool] = mapped_column(default=True, server_default=true())
    egg: Mapped[bool] = mapped_column(default=True, server_default=true())
    shellfish: Mapped[bool] = mapped_column(default=True, server_default=true())
    color: Mapped[str | None] = mapped_column(default=None)
    language: Mapped[str] = mapped_column(default="de")  # Language preference: 'en' or 'de'
    # Admins may change any session, pan and the global settings.
    is_admin: Mapped[bool] = mapped_column(default=False)
    # Put the session's ingredient of the hour into every rolled pan the diet allows.
    add_ingredient_of_the_hour: Mapped[bool] = mapped_column(default=False, server_default=false())
    # Their account is older than an allergen the app learned, and nobody has told them yet.
    allergen_notice_due: Mapped[bool] = mapped_column(default=False, server_default=false())
    # Tokens signed with an older version are rejected; a password change bumps it.
    token_version: Mapped[int] = mapped_column(default=0)

    # The pan card frame; `CardFrames` says which values exist and who may wear them.
    border_style: Mapped[str | None] = mapped_column(default="solid")
    border_texture: Mapped[str | None] = mapped_column(default=None)
    border_effect: Mapped[str] = mapped_column(default="none", server_default="none")

    # Leveling system
    experience_points: Mapped[int] = mapped_column(default=0)
    level_id: Mapped[int | None] = mapped_column(ForeignKey("level.id"))

    sessions: Mapped[list[RaclottoSession]] = relationship(
        "RaclottoSession", secondary=user_sessions, back_populates="members", lazy="selectin"
    )

    achievements: Mapped[list[Achievement]] = relationship("Achievement", secondary=user_achievements, lazy="selectin")

    level: Mapped[Level | None] = relationship("Level", lazy="selectin")

    achievement_progress: Mapped[list[UserAchievementProgress]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )

    profile_picture_history: Mapped[list[ProfilePictureHistory]] = relationship(
        "ProfilePictureHistory",
        back_populates="user",
        cascade="all, delete-orphan",
        foreign_keys="ProfilePictureHistory.user_id",
    )

    # Deleted with the user: without one, an event is everybody's.
    private_events: Mapped[list[Event]] = relationship(back_populates="only_for", cascade="all, delete-orphan")

    bingo_cards: Mapped[list[BingoCard]] = relationship(back_populates="user", cascade="all, delete-orphan")

    # Of every session; `Diet` reads it as a part of what they eat. Not loaded with the user, whom each poll loads.
    left_out: Mapped[list[LeftOutIngredient]] = relationship(back_populates="user", cascade="all, delete-orphan")

    # They stay paired without the user.
    paired_displays: Mapped[list[Display]] = relationship(back_populates="paired_by")

    # The key of the picture they show, their newest; null while they show none.
    picture_key: Mapped[str | None] = column_property(
        select(ProfilePictureHistory.key)
        .where(ProfilePictureHistory.user_id == id)
        .order_by(ProfilePictureHistory.created_at.desc(), ProfilePictureHistory.id.desc())
        .limit(1)
        .correlate_except(ProfilePictureHistory)
        .scalar_subquery()
    )
