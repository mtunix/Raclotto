from back.src.driver.database import db
from back.src.entity.ingredient import IngredientType
from back.src.entity.pan import Pan
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.rating import Rating
from back.src.entity.user import User
from back.src.interactor.levels import Levels
from back.src.interactor.pans import Pans
from back.src.interactor.personal_recap import Pair, PersonalRecap, PersonalRecaps
from back.src.interactor.preparation_types import PreparationTypes
from back.src.interactor.session_recap import SessionRecaps
from back.src.interactor.sessions import Sessions
from back.test.support import AppTest


class PersonalRecapTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.ben = self.make_user("ben")
        self.cleo = self.make_user("cleo")
        self.session = self.make_session("s1", creator=self.ana)
        self.potato = self.make_ingredient(self.session, "Potato")
        self.leek = self.make_ingredient(self.session, "Leek")
        self.corn = self.make_ingredient(self.session, "Corn")
        self.salsa = self.make_ingredient(self.session, "Salsa", IngredientType.SAUCE)

    def rate(self, pan: Pan, user: User, stars: float) -> None:
        db.session.add(Rating(rating=stars, user_id=user.id, pan_id=pan.id, session_id=self.session.id))
        db.session.commit()

    def recap(self, user: User | None = None, session: RaclottoSession | None = None) -> PersonalRecap:
        db.session.expire_all()
        return PersonalRecaps().of(session or self.session, user or self.ana)

    def top(self, user: User | None = None) -> list[tuple[str | None, int]]:
        return [(ingredient.name, count) for ingredient, count in self.recap(user).top_ingredients]

    def test_it_counts_only_their_own_pans_of_this_session(self):
        first = self.make_pan(self.ana, self.session, [self.potato, self.salsa], minutes_ago=30)
        largest = self.make_pan(self.ana, self.session, [self.potato, self.leek, self.salsa], minutes_ago=20)
        self.make_pan(self.ben, self.session, [self.potato, self.leek, self.corn, self.salsa], minutes_ago=40)
        other = self.make_session("s2")
        self.make_pan(self.ana, other, [self.make_ingredient(other, "Potato")], minutes_ago=50)

        recap = self.recap()

        self.assertEqual((recap.session, recap.user, recap.pan_count), (self.session, self.ana, 2))
        self.assertEqual((recap.first_pan, recap.largest_pan, recap.ingredient_count), (first, largest, 3))
        self.assertEqual(recap.xp, Levels().xp_for(first) + Levels().xp_for(largest))
        self.assertEqual(self.top(), [("Potato", 2), ("Salsa", 2), ("Leek", 1)])

    def test_xp_and_place_are_those_of_the_sessions_recap(self):
        # Equal XP and pans: the name decides there, so it does here.
        for user in (self.ben, self.ana):
            self.make_pan(user, self.session, [self.potato])
        Sessions().join(self.cleo, self.session)
        db.session.commit()

        ranking = SessionRecaps().of(self.session).participants
        recaps = [self.recap(participant.user) for participant in ranking]

        self.assertEqual([participant.user.name for participant in ranking], ["ana", "ben", "cleo"])
        self.assertEqual([recap.place for recap in recaps], [1, 2, 3])
        self.assertEqual([recap.xp for recap in recaps], [participant.xp for participant in ranking])
        self.assertEqual({recap.participant_count for recap in recaps}, {3})

    def test_somebody_without_a_pan_gets_an_empty_recap(self):
        self.rate(self.make_pan(self.ana, self.session, [self.potato]), self.cleo, 4)

        recap = self.recap(self.cleo)

        self.assertEqual((recap.pan_count, recap.xp, recap.ingredient_count, recap.top_ingredients), (0, 0, 0, []))
        self.assertEqual((recap.first_pan, recap.largest_pan, recap.favorite_pan, recap.pair), (None,) * 4)
        # Rating alone makes nobody a participant.
        self.assertEqual((recap.place, recap.participant_count, recap.ratings_given), (None, 1, 1))

    def test_the_top_five_go_by_pans_then_by_who_came_first(self):
        beet, egg, brie = (self.make_ingredient(self.session, name) for name in ("Beet", "Egg", "Brie"))
        self.make_pan(self.ana, self.session, [brie], minutes_ago=30)
        self.make_pan(self.ana, self.session, [egg, self.corn, self.leek], minutes_ago=20)
        self.make_pan(self.ana, self.session, [beet, self.leek, self.potato], minutes_ago=10)

        # Within a pan the older entry of the catalog goes first: Corn before Egg, and Potato before Beet, the sixth.
        self.assertEqual(self.top(), [("Leek", 2), ("Brie", 1), ("Corn", 1), ("Egg", 1), ("Potato", 1)])
        self.assertEqual(self.recap().ingredient_count, 6)

    def test_two_ingredients_of_one_name_stay_two(self):
        self.make_pan(self.ana, self.session, [self.potato, self.make_ingredient(self.session, "Potato")])

        self.assertEqual(self.top(), [("Potato", 1), ("Potato", 1)])

    def test_the_favorite_goes_by_their_own_stars(self):
        praised = self.make_pan(self.ana, self.session, [self.potato], minutes_ago=30)
        liked = self.make_pan(self.ana, self.session, [self.leek], minutes_ago=20)
        as_good = self.make_pan(self.ana, self.session, [self.corn], minutes_ago=10)
        of_ben = self.make_pan(self.ben, self.session, [self.corn])
        for pan, user, stars in (
            (praised, self.ben, 5),
            (praised, self.ana, 2),
            (liked, self.ana, 4.5),
            (as_good, self.ana, 4.5),
            (of_ben, self.ana, 5),
        ):
            self.rate(pan, user, stars)

        recap = self.recap()

        self.assertEqual((recap.favorite_pan, recap.favorite_stars, recap.ratings_given), (liked, 4.5, 4))

    def test_no_stars_of_their_own_make_no_favorite(self):
        pan = self.make_pan(self.ana, self.session, [self.potato])
        self.rate(pan, self.ben, 5)
        self.rate(pan, self.ana, 0)

        recap = self.recap()

        self.assertEqual((recap.favorite_pan, recap.favorite_stars), (None, 0))

    def test_the_pair_shared_the_most_pans_and_more_than_one(self):
        self.make_pan(self.ana, self.session, [self.corn, self.salsa], minutes_ago=30)
        self.make_pan(self.ana, self.session, [self.potato, self.leek], minutes_ago=20)
        self.make_pan(self.ben, self.session, [self.potato, self.leek])
        self.assertIsNone(self.recap().pair)

        self.make_pan(self.ana, self.session, [self.leek, self.salsa, self.potato], minutes_ago=10)
        self.assertEqual(self.recap().pair, Pair(self.potato, self.leek, 2))

        # As often, and in an earlier pan.
        self.make_pan(self.ana, self.session, [self.salsa, self.corn])
        self.assertEqual(self.recap().pair, Pair(self.corn, self.salsa, 2))

    def test_the_first_of_two_pans_as_large_is_the_largest(self):
        large = self.make_pan(self.ana, self.session, [self.potato, self.leek], minutes_ago=20)
        self.make_pan(self.ana, self.session, [self.corn, self.leek], minutes_ago=10)

        self.assertEqual(self.recap().largest_pan, large)

    def test_it_counts_rolled_cheese_and_golden_pans(self):
        cheesy, golden, picked = (
            self.make_pan(self.ana, self.session, [self.potato], minutes_ago=m) for m in (3, 2, 1)
        )
        cheesy.rolled_cheese, cheesy.cheese_level = True, 0
        golden.golden = True
        picked.cheese_level, picked.hand_picked = 9, True
        db.session.commit()

        recap = self.recap()

        self.assertEqual((recap.pan_count, recap.cheese_pan_count, recap.golden_pan_count), (3, 1, 1))
        self.assertEqual(recap.xp, Levels().xp_for(cheesy) + Levels().xp_for(golden))

    def test_it_stands_without_a_deleted_preparation_type_and_a_deleted_pan(self):
        grilled = PreparationTypes().add("Grilled", self.session)
        kept = self.make_pan(self.ana, self.session, [self.potato], minutes_ago=5)
        gone = self.make_pan(self.ana, self.session, [self.leek, self.corn], minutes_ago=9)
        kept.preparation_type = grilled
        db.session.commit()

        PreparationTypes().delete(grilled)
        Pans().delete(gone)
        db.session.commit()

        recap = self.recap()

        self.assertEqual((recap.pan_count, recap.first_pan, recap.largest_pan), (1, kept, kept))

    def test_guests_with_and_without_a_phone_have_one_too(self):
        for name, seated in (("eve", False), ("finn", True)):
            with self.subTest(name):
                guest = User(name=name, password=None, seated=seated)
                db.session.add(guest)
                db.session.commit()
                pan = self.make_pan(guest, self.session, [self.potato])

                recap = self.recap(guest)

                self.assertEqual((recap.pan_count, recap.first_pan), (1, pan))
