from sqlalchemy import select

from back.src.driver.database import db
from back.src.entity.bingo_card import BingoCard
from back.src.entity.bingo_game import BingoGame
from back.src.repository.base_repository import BaseRepository


class BingoCardRepository(BaseRepository[BingoCard]):
    """Repository for BingoCard entities."""

    def __init__(self) -> None:
        super().__init__(BingoCard)

    def winners_in(self, session_id: int) -> frozenset[int]:
        """The ids of the users whose card in the session's game has won."""
        query = select(BingoCard.user_id).join(BingoGame, BingoCard.game_id == BingoGame.id)
        return frozenset(
            db.session.scalars(query.where(BingoGame.session_id == session_id, BingoCard.won_turn.is_not(None)))
        )
