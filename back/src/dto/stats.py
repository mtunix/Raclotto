from pydantic import Field, model_validator

from back.src.dto.achievement import LeaderboardEntryDto
from back.src.dto.base import RequestDto, ResponseDto
from back.src.dto.event import EventDto
from back.src.dto.ingredient import IngredientDto
from back.src.dto.pan import PanDto
from back.src.dto.session import SessionSummaryDto
from back.src.dto.session_recap import ParticipantRecapDto
from back.src.entity.ingredient import IngredientType
from back.src.interactor.permissions import Permissions
from back.src.interactor.stats import ALL_TIME, Dashboard, NamedIngredient, PartyScope, Place, Scope, SessionScope


class StatsQuery(RequestDto):
    """A session's dashboard, a party's, or, with neither, all time's."""

    session_key: str | None = Field(default=None, min_length=1)
    party_id: int | None = None

    @model_validator(mode="after")
    def _one_scope(self) -> StatsQuery:
        if self.session_key is not None and self.party_id is not None:
            raise ValueError("Give a session_key or a party_id, not both")
        return self

    def scope(self) -> Scope:
        if self.session_key is not None:
            return SessionScope(self.session_key)
        if self.party_id is not None:
            return PartyScope(self.party_id)
        return ALL_TIME


class NamedIngredientDto(ResponseDto):
    """The ingredients of one name and type across the sessions' catalogs."""

    # Null only for ingredients stored before names were required.
    name: str | None
    type: IngredientType

    @classmethod
    def of(cls, ingredient: NamedIngredient) -> NamedIngredientDto:
        return cls(name=ingredient.name, type=ingredient.type)


class NamedIngredientRatingDto(ResponseDto):
    ingredient: NamedIngredientDto
    # Average stars of the pans it was in.
    avg_rating: float


class NamedIngredientUsageDto(ResponseDto):
    ingredient: NamedIngredientDto
    # Pans it was in.
    pan_count: int


class StatsCountersDto(ResponseDto):
    pan_count: int
    rating_count: int
    # Members and anyone who rolled.
    people: int


class PlaceDto(ResponseDto):
    """One session of the dashboard, closed ones included (`session.active`), with its own figures."""

    session: SessionSummaryDto
    pan_count: int
    people: int
    xp: int
    # Null while none of its pans is rated.
    average_rating: float | None
    # Null until a roll picks one, and once it runs out.
    ingredient_of_the_hour: IngredientDto | None

    @classmethod
    def of(cls, place: Place, viewer: Permissions) -> PlaceDto:
        pick = place.ingredient_of_the_hour
        return cls(
            session=SessionSummaryDto.of(place.session, viewer),
            pan_count=place.pan_count,
            people=place.people,
            xp=place.xp,
            average_rating=place.average_rating,
            ingredient_of_the_hour=IngredientDto.model_validate(pick) if pick is not None else None,
        )


class StatsDto(ResponseDto):
    """The dashboard of one session, a party or all time.

    The leaderboard is always all time's, and empty for a display.
    """

    # The newest: thirty of a session or party, ten of all time. `session_id` names each one's place.
    pans: list[PanDto]
    # The twenty newest of a session or party, whoever dismissed them; empty for all time.
    events: list[EventDto]
    counters: StatsCountersDto
    # Tonight: everyone in the session or party, by what their pans there earned; empty for all time.
    standings: list[ParticipantRecapDto]
    # Each session of the session or party, in the order they were created; empty for all time.
    places: list[PlaceDto]
    # Merged by name across catalogs; the ten best and the ten most used, best first.
    ingredients_top_rated: list[NamedIngredientRatingDto]
    ingredients_most_used: list[NamedIngredientUsageDto]
    leaderboard: list[LeaderboardEntryDto]

    @classmethod
    def of(cls, dashboard: Dashboard, viewer: Permissions) -> StatsDto:
        return cls(
            pans=PanDto.many(dashboard.pans, dashboard.authors, viewer),
            events=[EventDto.of(event) for event in dashboard.events],
            counters=StatsCountersDto(
                pan_count=dashboard.pan_count, rating_count=dashboard.rating_count, people=dashboard.people
            ),
            standings=[ParticipantRecapDto.of(participant) for participant in dashboard.standings],
            places=[PlaceDto.of(place, viewer) for place in dashboard.places],
            ingredients_top_rated=[
                NamedIngredientRatingDto(ingredient=NamedIngredientDto.of(ingredient), avg_rating=average)
                for ingredient, average in dashboard.top_rated
            ],
            ingredients_most_used=[
                NamedIngredientUsageDto(ingredient=NamedIngredientDto.of(ingredient), pan_count=count)
                for ingredient, count in dashboard.most_used
            ],
            leaderboard=LeaderboardEntryDto.ranking(dashboard.leaderboard),
        )
