from enum import Enum

from back.src.api.base_api import ApiErrorCode, BaseApi, ErrorSpec, found
from back.src.api.guard import guarded, permissions, within
from back.src.auth.middleware import get_current_user, require_auth
from back.src.auth.throttle import photo_limit
from back.src.dto.pan import (
    ClassicRollBody,
    CreatePanBody,
    EarlierRoundDto,
    ListPansQuery,
    PanDto,
    PanFilterOptionsDto,
    PanPageDto,
    PutPanPhotoBody,
    RollBanditPanBody,
    RollOnceBody,
    RollOutcomeDto,
    RollPanBody,
    RollQuery,
    RollRoundBody,
    RoundDto,
    RoundQuery,
    UpdatePanBody,
)
from back.src.dto.session import SessionKeyQuery
from back.src.entity.pan import Pan
from back.src.interactor.achievements import Achievements
from back.src.interactor.pan_history import PanFilter, PanHistory
from back.src.interactor.pan_photos import PanPhotos, PhotoRefused
from back.src.interactor.pan_roll import PanRoll, RollError, RollOptions
from back.src.interactor.pans import Pans
from back.src.interactor.rounds import RoundError, Rounds
from back.src.repository.pan_repository import PanRepository
from back.src.repository.session_repository import SessionRepository
from back.src.repository.user_repository import UserRepository

_ROLL_ERRORS = {
    RollError.Kind.SESSION_NOT_FOUND: ErrorSpec(ApiErrorCode.resource_not_found, 404, "Session not found"),
    RollError.Kind.SESSION_CLOSED: ErrorSpec(ApiErrorCode.session_closed, 409, "Session closed"),
    RollError.Kind.PREPARATION_TYPE_NOT_FOUND: ErrorSpec(
        ApiErrorCode.resource_not_found, 404, "Preparation type not found"
    ),
    RollError.Kind.PREPARATION_TYPE_NOT_IN_SESSION: ErrorSpec(
        ApiErrorCode.incorrect_parameters, 400, "Invalid preparation type"
    ),
    RollError.Kind.NO_INGREDIENTS: ErrorSpec(ApiErrorCode.incorrect_parameters, 400, "Invalid ingredient selection"),
    RollError.Kind.INGREDIENT_NOT_DRAWABLE: ErrorSpec(
        ApiErrorCode.incorrect_parameters, 400, "Ingredient not drawable"
    ),
    RollError.Kind.NOTHING_CHECKED: ErrorSpec(ApiErrorCode.allergens_unchecked, 409, "Nothing checked for allergens"),
    RollError.Kind.NOT_TOLERATED: ErrorSpec(ApiErrorCode.not_tolerated, 409, "Ingredient not tolerated"),
    RollError.Kind.INVALID_OPTIONS: ErrorSpec(ApiErrorCode.missing_required_body_field, 400, "Invalid roll options"),
}

_ROUND_ERRORS: dict[Enum, ErrorSpec] = {
    RoundError.Kind.NOT_A_MEMBER: ErrorSpec(
        ApiErrorCode.incorrect_parameters, 400, "Not a member", pointer="/body/user_ids"
    ),
    RoundError.Kind.ALREADY_ROLLED: ErrorSpec(ApiErrorCode.round_already_rolled, 409, "Already rolled"),
    RoundError.Kind.NOBODY_SERVED: ErrorSpec(ApiErrorCode.nobody_served, 409, "Nobody served"),
    RoundError.Kind.NOTHING_CHECKED: ErrorSpec(ApiErrorCode.round_unchecked, 409, "Nothing checked for allergens"),
    **{
        kind: _ROLL_ERRORS[kind]
        for kind in (RollError.Kind.PREPARATION_TYPE_NOT_FOUND, RollError.Kind.PREPARATION_TYPE_NOT_IN_SESSION)
    },
}


class PanApi(BaseApi):
    url_prefix = "/pans"

    def __init__(self) -> None:
        super().__init__()
        self.repository = PanRepository()
        self.sessions = SessionRepository()
        self.users = UserRepository()

    def _roll(self, query: RollQuery, body: RollOnceBody, options: RollOptions) -> RollOutcomeDto:
        user = get_current_user()
        # Everybody may win at bingo with one pan: what judged the roll then serves the winners too.
        pan_roll = PanRoll(achievements=Achievements(one_transaction=True))
        return RollOutcomeDto.of(pan_roll.roll(user, query.session_key, options, body.roll_id), user)

    def _pan(self, pan_id: int) -> Pan:
        return found(self.repository.by_id(pan_id), "Pan")

    def _dto(self, pan: Pan) -> PanDto:
        return PanDto.of(pan, self.users.by_id(pan.user_id))

    @staticmethod
    def _classic(body: ClassicRollBody) -> RollOptions:
        return RollOptions(
            num_fill=body.num_fill,
            num_sauce=body.num_sauce,
            preparation_type_id=body.preparation_type_id,
            roll_preparation_type=body.roll_prep_type,
            roll_cheese=body.roll_cheese,
        )

    @BaseApi.endpoint(
        "/generate",
        ["POST"],
        query=RollQuery,
        body=RollPanBody,
        response=RollOutcomeDto,
        operation_id="rollPan",
        raises=_ROLL_ERRORS,
    )
    @require_auth
    def generate(self, query: RollQuery, body: RollPanBody) -> RollOutcomeDto:
        """Roll a pan with a fixed number of fills and sauces."""
        return self._roll(query, body, self._classic(body))

    @BaseApi.endpoint(
        "/round",
        ["GET"],
        query=RoundQuery,
        response=EarlierRoundDto,
        operation_id="findRound",
        errors=(403, 404),
    )
    @require_auth
    def find_round(self, query: RoundQuery) -> EarlierRoundDto:
        """Whether the round with this id was rolled, for whoever may roll one and got no answer."""
        session = found(self.sessions.by_key(query.session_key), "Session")
        with guarded():
            permissions().roll_round(session)
        served = Rounds().served(session, query.round_id)
        return EarlierRoundDto(rolled=served is not None, user_ids=served or [])

    @BaseApi.endpoint(
        "/round",
        ["POST"],
        query=RollQuery,
        body=RollRoundBody,
        response=RoundDto,
        operation_id="rollRound",
        errors=(403, 404, 409),
        raises=_ROUND_ERRORS,
    )
    @require_auth
    def round(self, query: RollQuery, body: RollRoundBody) -> RoundDto:
        """Roll a pan for each of these members, by their own diets; the session's creator or an admin only."""
        session = found(self.sessions.by_key(query.session_key), "Session")
        with guarded():
            permissions().roll_round(session)
        round_ = Rounds().roll(get_current_user(), session, body.round_id, body.user_ids, self._classic(body))
        return RoundDto.of(round_, self.users.by_ids(body.user_ids))

    @BaseApi.endpoint(
        "/generate/bandit",
        ["POST"],
        query=RollQuery,
        body=RollBanditPanBody,
        response=RollOutcomeDto,
        operation_id="rollBanditPan",
        raises=_ROLL_ERRORS,
    )
    @require_auth
    def generate_bandit(self, query: RollQuery, body: RollBanditPanBody) -> RollOutcomeDto:
        """Roll a pan with a random fill/sauce split (bandit mode)."""
        return self._roll(
            query,
            body,
            RollOptions(
                total_columns=body.total_columns,
                roll_preparation_type=body.roll_prep_type,
                roll_cheese=body.roll_cheese,
            ),
        )

    @BaseApi.endpoint(
        "",
        ["POST"],
        query=RollQuery,
        body=CreatePanBody,
        response=RollOutcomeDto,
        operation_id="createPan",
        raises=_ROLL_ERRORS,
    )
    @require_auth
    def create_pan(self, query: RollQuery, body: CreatePanBody) -> RollOutcomeDto:
        """Create a pan from hand-picked ingredients."""
        return self._roll(query, body, RollOptions(ingredient_ids=body.ingredients, name=body.name or None))

    @BaseApi.endpoint("", ["GET"], query=ListPansQuery, response=PanPageDto, operation_id="listPans")
    @require_auth
    def list_pans(self, query: ListPansQuery) -> PanPageDto:
        """List the filtered pans in the requested order, newest first by default, one page at a time."""
        pan_filter = PanFilter(
            session_key=query.session_key,
            user_ids=query.user_id,
            ratings=query.rating,
            ingredient_counts=query.ingredient_count,
        )
        pans, total = PanHistory().page(pan_filter, query.sort, query.direction, query.limit, query.offset)
        authors = self.users.by_ids(pan.user_id for pan in pans)
        return PanPageDto(
            items=PanDto.many(pans, authors),
            total=total,
            limit=query.limit,
            offset=query.offset,
            has_more=query.limit is not None and query.offset + len(pans) < total,
        )

    @BaseApi.endpoint(
        "/filters", ["GET"], query=SessionKeyQuery, response=PanFilterOptionsDto, operation_id="getPanFilterOptions"
    )
    @require_auth
    def filter_options(self, query: SessionKeyQuery) -> PanFilterOptionsDto:
        """The authors, ratings and ingredient count ranges of all the session's pans, to filter the list by."""
        return PanFilterOptionsDto.of(PanHistory().filter_options(query.session_key))

    @BaseApi.endpoint("/<int:pan_id>", ["GET"], response=PanDto, operation_id="getPan", errors=(404,))
    @require_auth
    def get_pan(self, pan_id: int) -> PanDto:
        """Get a pan by id."""
        return self._dto(self._pan(pan_id))

    @BaseApi.endpoint(
        "/<int:pan_id>",
        ["PATCH"],
        body=UpdatePanBody,
        response=PanDto,
        operation_id="updatePan",
        errors=(403, 404, 409),
    )
    @require_auth
    def update_pan(self, pan_id: int, body: UpdatePanBody) -> PanDto:
        """Rename your own pan."""
        pan = self._pan(pan_id)
        with guarded():
            permissions().rename_pan(pan)
        Pans().rename(pan, body.name)
        return self._dto(pan)

    @BaseApi.endpoint("/<int:pan_id>", ["DELETE"], status=204, operation_id="deletePan", errors=(403, 404, 409))
    @require_auth
    def delete_pan(self, pan_id: int) -> None:
        """Delete your own pan with its ratings; the XP it earned stays."""
        pan = self._pan(pan_id)
        with guarded():
            permissions().delete_pan(pan)
        Pans().delete(pan)

    @BaseApi.endpoint(
        "/<int:pan_id>/photo",
        ["PUT"],
        body=PutPanPhotoBody,
        response=PanDto,
        operation_id="putPanPhoto",
        errors=(403, 404, 409, 429),
        raises={
            PhotoRefused: ErrorSpec(ApiErrorCode.incorrect_parameters, 400, "Photo refused", pointer="/body/photo")
        },
    )
    @require_auth
    def put_photo(self, pan_id: int, body: PutPanPhotoBody) -> PanDto:
        """Add a photo to your own pan, or replace the one it has."""
        pan = self._pan(pan_id)
        with guarded():
            permissions().photograph_pan(pan)
        with within(photo_limit(), "Too many photos", "Too many photos uploaded"):
            PanPhotos().put(pan, body.content)
        return self._dto(pan)

    @BaseApi.endpoint(
        "/<int:pan_id>/photo", ["DELETE"], response=PanDto, operation_id="removePanPhoto", errors=(403, 404)
    )
    @require_auth
    def remove_photo(self, pan_id: int) -> PanDto:
        """Remove a pan's photo, if it has one; also in a closed session."""
        pan = self._pan(pan_id)
        with guarded():
            permissions().remove_photo(pan)
        PanPhotos().remove(pan)
        return self._dto(pan)
