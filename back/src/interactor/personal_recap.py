"""Personal recap: what a session came to for one person, told to nobody else, as it shows what they eat.

    recap = PersonalRecaps().of(session, user)

It counts every pan of theirs in the session, hand-picked ones too, and works while the session is open. Somebody
without a pan there gets a recap of 0 pans. Their place is the one the session's recap ranks them at
(``rank_participants``); somebody who is no participant has none.

Ties go to what came first: the favorite, the largest pan and the pair to the earlier pan, and an ingredient that was
in as many pans as another ranks before it if it was in an earlier one; within one pan the older catalog entry goes
first. The favorite is the pan of their own they gave the most stars, whatever others gave it; 0 stars make none.
Two ingredients are a pair once they shared a second pan. Ingredients are told apart by id, as a session has one
catalog. Read-only.
"""

from collections import Counter
from dataclasses import dataclass
from itertools import combinations

from back.src.entity.ingredient import Ingredient
from back.src.entity.pan import Pan
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.levels import Levels
from back.src.interactor.session_recap import people_in, rank_participants
from back.src.repository.pan_repository import PanRepository

TOP = 5


@dataclass(frozen=True)
class Pair:
    first: Ingredient
    second: Ingredient
    pan_count: int


@dataclass(frozen=True)
class PersonalRecap:
    session: RaclottoSession
    user: User
    pan_count: int
    xp: int
    place: int | None
    participant_count: int
    # Different ones, over all their pans.
    ingredient_count: int
    first_pan: Pan | None
    largest_pan: Pan | None
    # With the number of their pans it was in, most first.
    top_ingredients: list[tuple[Ingredient, int]]
    favorite_pan: Pan | None
    # What they gave it.
    favorite_stars: float
    cheese_pan_count: int
    golden_pan_count: int
    pair: Pair | None
    # In the whole session, to their own pans too.
    ratings_given: int


class PersonalRecaps:
    def __init__(self, levels: Levels | None = None) -> None:
        self._levels = levels or Levels()
        self._pans = PanRepository()

    def of(self, session: RaclottoSession, user: User) -> PersonalRecap:
        pans = self._pans.of_session(session.id)
        xp = {pan.id: self._levels.xp_for(pan) for pan in pans}
        people = people_in(session, pans).values()
        ranking = [participant.user.id for participant in rank_participants(people, pans, xp)]
        (figures,) = rank_participants([user], pans, xp)

        # Oldest first, so that max and Counter.most_common, which keep the first of equals, settle every tie.
        own = [pan for pan in pans if pan.user_id == user.id]
        stars = {pan.id: rating.rating for pan in own for rating in pan.ratings if rating.user_id == user.id}
        favorite = max((pan for pan in own if stars.get(pan.id)), key=lambda pan: stars[pan.id], default=None)
        ingredients = {ingredient.id: ingredient for pan in own for ingredient in pan.ingredients}
        contents = [sorted(ingredient.id for ingredient in pan.ingredients) for pan in own]
        uses = Counter(ingredient_id for ids in contents for ingredient_id in ids)

        return PersonalRecap(
            session=session,
            user=user,
            pan_count=figures.pan_count,
            xp=figures.xp,
            place=ranking.index(user.id) + 1 if user.id in ranking else None,
            participant_count=len(ranking),
            ingredient_count=len(ingredients),
            first_pan=own[0] if own else None,
            largest_pan=max(own, key=lambda pan: len(pan.ingredients), default=None),
            top_ingredients=[(ingredients[ingredient_id], count) for ingredient_id, count in uses.most_common(TOP)],
            favorite_pan=favorite,
            favorite_stars=stars[favorite.id] if favorite else 0,
            cheese_pan_count=sum(pan.rolled_cheese for pan in own),
            golden_pan_count=sum(pan.golden for pan in own),
            pair=_pair(contents, ingredients),
            ratings_given=figures.ratings_given,
        )


def _pair(contents: list[list[int]], ingredients: dict[int, Ingredient]) -> Pair | None:
    together = Counter(pair for ids in contents for pair in combinations(ids, 2))
    if not together:
        return None
    ((first, second), count) = together.most_common(1)[0]
    return Pair(ingredients[first], ingredients[second], count) if count > 1 else None
