from back.src.dto.base import ResponseDto
from back.src.dto.ingredient import IngredientDto
from back.src.dto.pan import PanDto
from back.src.dto.session import SessionDto
from back.src.dto.session_recap import IngredientUsageDto
from back.src.entity.pan import Pan
from back.src.interactor.permissions import Permissions
from back.src.interactor.personal_recap import PersonalRecap


class FavoritePanDto(ResponseDto):
    pan: PanDto
    # What its author gave it, not its average.
    stars: float


class IngredientPairDto(ResponseDto):
    first: IngredientDto
    second: IngredientDto
    # Pans both were in.
    pan_count: int


class PersonalRecapDto(ResponseDto):
    """A session summed up for the signed-in user alone."""

    session: SessionDto
    # 0: they have no pan there, and nothing below names one.
    pan_count: int
    # What their pans in this session earned.
    xp: int
    # Counted as in the session's recap; null for somebody who is no participant.
    place: int | None
    participant_count: int
    # Different ingredients over all their pans.
    ingredient_count: int
    first_pan: PanDto | None
    largest_pan: PanDto | None
    # At most five, the one in the most of their pans first.
    top_ingredients: list[IngredientUsageDto]
    # The pan of their own they gave the most stars; null while they gave none any.
    favorite_pan: FavoritePanDto | None
    # Pans whose cheese level was rolled.
    cheese_pan_count: int
    golden_pan_count: int
    # The two ingredients most often in one pan; null unless that happened twice.
    pair: IngredientPairDto | None
    ratings_given: int

    @classmethod
    def of(cls, recap: PersonalRecap, viewer: Permissions) -> PersonalRecapDto:
        named = {pan.id: pan for pan in (recap.first_pan, recap.largest_pan, recap.favorite_pan) if pan is not None}
        dtos = {dto.id: dto for dto in PanDto.many(list(named.values()), {recap.user.id: recap.user}, viewer)}

        def dto(pan: Pan | None) -> PanDto | None:
            return dtos[pan.id] if pan is not None else None

        favorite = dto(recap.favorite_pan)
        return cls(
            session=SessionDto.of(recap.session, viewer),
            pan_count=recap.pan_count,
            xp=recap.xp,
            place=recap.place,
            participant_count=recap.participant_count,
            ingredient_count=recap.ingredient_count,
            first_pan=dto(recap.first_pan),
            largest_pan=dto(recap.largest_pan),
            top_ingredients=[
                IngredientUsageDto(ingredient=IngredientDto.model_validate(ingredient), pan_count=count)
                for ingredient, count in recap.top_ingredients
            ],
            favorite_pan=FavoritePanDto(pan=favorite, stars=recap.favorite_stars) if favorite is not None else None,
            cheese_pan_count=recap.cheese_pan_count,
            golden_pan_count=recap.golden_pan_count,
            pair=IngredientPairDto(
                first=IngredientDto.model_validate(recap.pair.first),
                second=IngredientDto.model_validate(recap.pair.second),
                pan_count=recap.pair.pan_count,
            )
            if recap.pair is not None
            else None,
            ratings_given=recap.ratings_given,
        )
