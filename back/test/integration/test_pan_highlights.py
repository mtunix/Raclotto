from back.src.driver.database import db
from back.src.entity.event import Event
from back.src.entity.pan import Pan
from back.src.entity.rating import Rating
from back.src.interactor.pan_highlights import PanHighlight, PanHighlights
from back.test.support import AppTest


class PanHighlightsTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.ben = self.make_user("ben")
        self.cy = self.make_user("cy")
        self.s1 = self.make_session("s1")
        self.s2 = self.make_session("s2")
        potato = self.make_ingredient(self.s1, "Potato")
        self.pan = self.make_pan(self.ana, self.s1, [potato])
        self.other = self.make_pan(self.ben, self.s1, [potato])

    def rate(self, pan: Pan, *stars: int) -> None:
        for rater, rating in zip((self.ana, self.ben, self.cy), stars, strict=False):
            db.session.add(Rating(rating=rating, user_id=rater.id, pan_id=pan.id, session_id=pan.session_id))
        db.session.commit()

    def announce(self, event_type: str, session_id: int, data: dict) -> None:
        db.session.add(Event(session_id=session_id, event_type=event_type, message="", data=data))
        db.session.commit()

    def highlights(self, pan: Pan) -> list[PanHighlight]:
        db.session.expire_all()
        return PanHighlights().of([pan])[pan.id]

    def test_a_plain_pan_has_none(self):
        self.assertEqual(self.highlights(self.pan), [])

    def test_top_rated_takes_four_and_a_half_stars_from_two_raters(self):
        self.rate(self.pan, 5)
        self.assertEqual(self.highlights(self.pan), [])

        self.rate(self.other, 5, 4)
        self.assertEqual(self.highlights(self.other), ["top_rated"])

    def test_four_stars_on_average_is_not_top_rated(self):
        self.rate(self.pan, 5, 4, 3)

        self.assertEqual(self.highlights(self.pan), [])

    def test_the_ingredient_of_the_hour_shows(self):
        self.pan.ingredient_of_the_hour = True
        db.session.commit()

        self.assertEqual(self.highlights(self.pan), ["ingredient_of_the_hour"])

    def test_both_pans_of_a_swap_show_it(self):
        self.announce("pan_swap", self.s1.id, {"pan1_id": self.other.id, "pan2_id": self.pan.id})

        self.assertEqual(self.highlights(self.pan), ["pan_swap"])
        self.assertEqual(self.highlights(self.other), ["pan_swap"])

    def test_a_twin_announced_in_the_pans_own_session_shows(self):
        twin = self.make_pan(self.cy, self.s2, [])
        self.announce("twin_pan", self.s2.id, {"pan1_id": twin.id, "pan2_id": self.pan.id})
        self.announce("twin_pan", self.s1.id, {"pan1_id": twin.id, "pan2_id": self.pan.id})

        self.assertEqual(self.highlights(self.pan), ["twin_pan"])
        self.assertEqual(self.highlights(twin), ["twin_pan"])

    def test_highlights_come_in_a_fixed_order(self):
        self.pan.ingredient_of_the_hour = True
        self.rate(self.pan, 5, 5)
        self.announce("twin_pan", self.s1.id, {"pan1_id": self.pan.id, "pan2_id": 999})
        self.announce("pan_swap", self.s1.id, {"pan1_id": self.pan.id, "pan2_id": self.other.id})

        self.assertEqual(self.highlights(self.pan), ["top_rated", "ingredient_of_the_hour", "pan_swap", "twin_pan"])

    def test_events_without_pans_name_none(self):
        self.announce("ingredient_of_the_hour", self.s1.id, {"ingredient_id": self.pan.id})
        self.announce("pan_swap", self.s1.id, {"pan1_id": "x"})

        self.assertEqual(self.highlights(self.pan), [])
