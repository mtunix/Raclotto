from back.src.api.base_api import ApiErrorCode, BaseApi, ErrorSpec, found
from back.src.api.guard import guarded, permissions
from back.src.auth.middleware import get_current_display, get_current_user, require_auth, require_auth_or_display
from back.src.dto.bingo import BingoDto, BingoGameDto, NamedBingoCardDto, StartBingoBody, TakeBingoCardBody
from back.src.dto.session import SessionKeyQuery
from back.src.entity.raclotto_session import RaclottoSession
from back.src.interactor.bingo import Bingo, BingoError
from back.src.repository.session_repository import SessionRepository


class BingoApi(BaseApi):
    """Everybody plays with a card of their own; whoever manages the session starts a game and prints the cards."""

    url_prefix = "/bingo"

    def __init__(self) -> None:
        super().__init__()
        self.sessions = SessionRepository()

    def _session(self, session_key: str) -> RaclottoSession:
        return found(self.sessions.by_key(session_key), "Session")

    def _run(self, session_key: str) -> RaclottoSession:
        session = self._session(session_key)
        with guarded():
            permissions().run_bingo(session)
        return session

    @BaseApi.endpoint(
        "",
        ["GET"],
        query=SessionKeyQuery,
        response=BingoDto,
        operation_id="getBingo",
        errors=(403, 404),
        revalidated=True,
    )
    @require_auth_or_display
    def get_bingo(self, query: SessionKeyQuery) -> BingoDto:
        """Get the session's bingo game with its winners and the signed-in user's card; a display gets no card."""
        game = self._session(query.session_key).bingo_game
        viewer = get_current_user() if get_current_display() is None else None
        return BingoDto(game=BingoGameDto.of(game, viewer) if game is not None else None)

    @BaseApi.endpoint(
        "",
        ["POST"],
        body=StartBingoBody,
        response=BingoGameDto,
        operation_id="startBingo",
        errors=(403, 404, 409),
        raises={
            BingoError.Kind.TOO_FEW_LABELS: ErrorSpec(ApiErrorCode.bingo_too_few_labels, 409, "Too few ingredients"),
            BingoError.Kind.ALREADY_STARTED: ErrorSpec(ApiErrorCode.bingo_already_started, 409, "Already started"),
        },
    )
    @require_auth
    def start_bingo(self, body: StartBingoBody) -> BingoGameDto:
        """Start a bingo game and deal every member a card; the running one is over."""
        game = Bingo().start(self._run(body.session_key), body.replaces, body.size)
        return BingoGameDto.of(game, get_current_user())

    @BaseApi.endpoint(
        "/card",
        ["POST"],
        body=TakeBingoCardBody,
        response=BingoGameDto,
        operation_id="takeBingoCard",
        errors=(404, 409),
        raises={BingoError.Kind.NO_GAME: ErrorSpec(ApiErrorCode.resource_not_found, 404, "No bingo game")},
    )
    @require_auth
    def take_bingo_card(self, body: TakeBingoCardBody) -> BingoGameDto:
        """Deal the signed-in user a card of the running game, unless they have one."""
        user = get_current_user()
        return BingoGameDto.of(Bingo().take(self._session(body.session_key), user), user)

    @BaseApi.endpoint(
        "/cards",
        ["GET"],
        query=SessionKeyQuery,
        response=list[NamedBingoCardDto],
        operation_id="listBingoCards",
        errors=(403, 404),
    )
    @require_auth
    def list_bingo_cards(self, query: SessionKeyQuery) -> list[NamedBingoCardDto]:
        """List everybody's card by name, for whoever runs the game; none without one."""
        game = self._run(query.session_key).bingo_game
        return [NamedBingoCardDto.of(card) for card in Bingo().cards(game)] if game is not None else []
