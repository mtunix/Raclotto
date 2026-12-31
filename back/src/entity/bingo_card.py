from typing import TYPE_CHECKING

from sqlalchemy import JSON, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from back.src.driver.database import Base

if TYPE_CHECKING:
    from back.src.entity.bingo_game import BingoGame
    from back.src.entity.user import User


class BingoCard(Base):
    __tablename__ = "bingo_card"
    __table_args__ = (UniqueConstraint("game_id", "user_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    game_id: Mapped[int] = mapped_column(ForeignKey("bingo_game.id"))
    user_id: Mapped[int] = mapped_column(ForeignKey("user.id"), index=True)
    # Indexes into the game's labels, row by row without the free centre, if the game's size has one.
    labels: Mapped[list[int]] = mapped_column(JSON)
    # Only what was marked in a later turn counts on this card.
    dealt_turn: Mapped[int]
    # The turn its first line was full; null: none yet.
    won_turn: Mapped[int | None]

    game: Mapped[BingoGame] = relationship(back_populates="cards")
    user: Mapped[User] = relationship(back_populates="bingo_cards")
