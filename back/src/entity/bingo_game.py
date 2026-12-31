import secrets
from typing import TYPE_CHECKING, Literal, TypedDict

from sqlalchemy import JSON, ForeignKey, Integer
from sqlalchemy.orm import Mapped, mapped_column, relationship

from back.src.driver.database import Base

if TYPE_CHECKING:
    from back.src.entity.bingo_card import BingoCard
    from back.src.entity.raclotto_session import RaclottoSession


# Never fewer than 5: pages of the first release that are still open draw 25 cells (ADR 0035).
type BingoSize = Literal[5, 6, 7]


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
    # The cells in a row of its cards, and the rows.
    size: Mapped[BingoSize] = mapped_column(Integer, default=5, server_default="5")
    # How many pans have counted so far.
    turn: Mapped[int] = mapped_column(default=0, server_default="0")
    labels: Mapped[list[StoredLabel]] = mapped_column(JSON)
    # For each label the last turn that marked it, 0: none. Apart from the labels, so that a pan writes little.
    marked: Mapped[list[int]] = mapped_column(JSON)

    session: Mapped[RaclottoSession] = relationship(back_populates="bingo_game")
    cards: Mapped[list[BingoCard]] = relationship(back_populates="game", cascade="all", order_by="BingoCard.id")
