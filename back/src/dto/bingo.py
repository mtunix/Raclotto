from pydantic import Field

from back.src.dto.base import RequestDto, ResponseDto
from back.src.dto.user import UserSummaryDto
from back.src.entity.bingo_game import BingoGame, BingoSize
from back.src.entity.user import User
from back.src.interactor.bingo import Bingo, Card


class BingoCellDto(ResponseDto):
    # The ingredient's name; null in the free centre, which is always marked and which only odd sizes have.
    label: str | None
    marked: bool
    # No roll can bring it any more; it stays marked if it was.
    ran_out: bool


class BingoCardDto(ResponseDto):
    # The cells in a row, and the rows.
    size: BingoSize
    # Row by row.
    cells: list[BingoCellDto]
    # The full lines, each as `size` indexes into the cells.
    lines: list[list[int]]
    # Which pan of the game brought the first line; null: none yet.
    won_turn: int | None

    @classmethod
    def of(cls, card: Card) -> BingoCardDto:
        return cls(
            size=card.size,
            cells=[BingoCellDto.model_validate(cell) for cell in card.cells],
            lines=[list(line) for line in card.lines],
            won_turn=card.won_turn,
        )


class NamedBingoCardDto(ResponseDto):
    """A card among everybody's, as whoever runs the game prints them."""

    user: UserSummaryDto
    card: BingoCardDto

    @classmethod
    def of(cls, card: Card) -> NamedBingoCardDto:
        return cls(user=UserSummaryDto.of(card.user), card=BingoCardDto.of(card))


class BingoWinnerDto(ResponseDto):
    user: UserSummaryDto
    # Which pan of the game it was; the same one for those who won together.
    turn: int


class BingoGameDto(ResponseDto):
    # Names the game when a new one replaces it.
    key: str
    # That of its cards.
    size: BingoSize
    # How many pans have counted so far.
    turn: int
    # How many people have a card.
    players: int
    # The first ones first.
    winners: list[BingoWinnerDto]
    # The viewer's; null: they have none until they ask for one or roll, and a display never has.
    card: BingoCardDto | None

    @classmethod
    def of(cls, game: BingoGame, viewer: User | None) -> BingoGameDto:
        """The game with the viewer's card; ``None``: a display's, which has none."""
        bingo = Bingo()
        card = bingo.card(game, viewer) if viewer is not None else None
        return cls(
            key=game.key,
            size=game.size,
            turn=game.turn,
            players=len(game.cards),
            winners=[BingoWinnerDto(user=UserSummaryDto.of(user), turn=turn) for user, turn in bingo.winners(game)],
            card=BingoCardDto.of(card) if card is not None else None,
        )


class BingoDto(ResponseDto):
    # Null: none was started in the session yet.
    game: BingoGameDto | None


class StartBingoBody(RequestDto):
    session_key: str = Field(min_length=1)
    # The key of the running game, which is over with this; null if none is running.
    replaces: str | None
    # Pages from before there was a choice leave it out.
    size: BingoSize = 5


class TakeBingoCardBody(RequestDto):
    session_key: str = Field(min_length=1)
