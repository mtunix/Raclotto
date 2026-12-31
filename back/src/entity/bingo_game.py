import secrets
from typing import TYPE_CHECKING, TypedDict

from sqlalchemy import JSON, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from back.src.driver.database import Base

if TYPE_CHECKING:
    from back.src.entity.bingo_card import BingoCard
    from back.src.entity.raclotto_session import RaclottoSession


class StoredLabel(TypedDict):
    # As shown on the cards.
    name: str
    # The `same_name` its ingredients had at the start.
    key: str
    ingredient_ids: list[int]


class BingoGame(Base):
    """The session's one bingo game; a new one replaces it (`interactor/bingo.py`)."""

    __tablename__ = "bingo_game"

    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[int] = mapped_column(ForeignKey("session.id"), unique=True)
    # Names the game to whoever replaces it: its id may be given out again once it is gone.
    key: Mapped[str] = mapped_column(default=lambda: secrets.token_urlsafe(9))
    # How many pans have counted so far.
    turn: Mapped[int] = mapped_column(default=0, server_default="0")
    labels: Mapped[list[StoredLabel]] = mapped_column(JSON)
    # For each label the last turn that marked it, 0: none. Apart from the labels, so that a pan writes little.
    marked: Mapped[list[int]] = mapped_column(JSON)

    session: Mapped[RaclottoSession] = relationship(back_populates="bingo_game")
    cards: Mapped[list[BingoCard]] = relationship(back_populates="game", cascade="all", order_by="BingoCard.id")
