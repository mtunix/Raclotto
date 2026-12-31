from datetime import datetime, timedelta

from back.src.driver.database import db
from back.src.entity.event import Event
from back.src.entity.ingredient import IngredientType
from back.src.entity.rating import Rating
from back.src.interactor.levels import Levels
from back.src.interactor.parties import Parties
from back.src.interactor.sessions import Sessions
from back.src.interactor.stats import ALL_TIME, NamedIngredient, PartyScope, SessionScope, Stats
from back.src.repository.achievement_repository import AchievementRepository
from back.src.repository.event_repository import EventRepository
from back.test.support import AppTest

FILL, SAUCE = IngredientType.FILL, IngredientType.SAUCE


class StatsTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.ben = self.make_user("ben")
        self.s1 = self.make_session("s1", creator=self.ana)
        self.s2 = self.make_session("s2", creator=self.ben)
        self.potato = self.make_ingredient(self.s1, "Potato")
        self.leek = self.make_ingredient(self.s1, "Leek")
        self.aioli = self.make_ingredient(self.s1, "Aioli", SAUCE)
        self.corn = self.make_ingredient(self.s2, "Corn")
        self.old = self.make_pan(self.ana, self.s1, [self.potato, self.aioli], minutes_ago=10)
        self.new = self.make_pan(self.ben, self.s1, [self.potato, self.leek], minutes_ago=1)
        self.other = self.make_pan(self.ben, self.s2, [self.corn], minutes_ago=5)
        self.rate((self.old, self.ben, 5), (self.new, self.ana, 2), (self.other, self.ana, 4))
        self.ben.achievements.append(AchievementRepository().all()[0])
        db.session.commit()

    def rate(self, *ratings):
        for pan, rater, stars in ratings:
            db.session.add(Rating(rating=stars, user_id=rater.id, pan_id=pan.id, session_id=pan.session_id))
        db.session.commit()

    def event(self, session, minutes_ago: int, event_type: str = "pan_swap", data: dict | None = None) -> Event:
        event = Event(
            session_id=session.id,
            event_type=event_type,
            message="",
            data=data,
            created_at=datetime.now() - timedelta(minutes=minutes_ago),
        )
        db.session.add(event)
        db.session.commit()
        return event

    def party(self):
        Parties().link(self.s1, self.s2)
        db.session.commit()
        return self.s1.party

    def test_a_sessions_dashboard(self):
        dashboard = Stats().of(SessionScope("s1"))

        self.assertEqual(dashboard.pans, [self.new, self.old])
        self.assertEqual(dashboard.authors, {self.ana.id: self.ana, self.ben.id: self.ben})
        self.assertEqual(
            dashboard.top_rated,
            [
                (NamedIngredient("Aioli", SAUCE), 5.0),
                (NamedIngredient("Potato", FILL), 3.5),
                (NamedIngredient("Leek", FILL), 2.0),
            ],
        )
        self.assertEqual(
            dashboard.most_used,
            [
                (NamedIngredient("Potato", FILL), 2),
                (NamedIngredient("Aioli", SAUCE), 1),
                (NamedIngredient("Leek", FILL), 1),
            ],
        )
        self.assertEqual([row[1] for row in dashboard.leaderboard], ["ben", "ana"])

    def test_a_sessions_counters_and_standings_count_members_who_have_not_rolled(self):
        cleo = self.make_user("cleo")
        Sessions().join(cleo, self.s1)
        db.session.commit()

        dashboard = Stats().of(SessionScope("s1"))

        self.assertEqual((dashboard.pan_count, dashboard.rating_count, dashboard.people), (2, 2, 3))
        xp = Levels().xp_for
        self.assertEqual(
            [(p.user.name, p.pan_count, p.xp, p.average_rating) for p in dashboard.standings],
            [("ana", 1, xp(self.old), 5.0), ("ben", 1, xp(self.new), 2.0), ("cleo", 0, 0, None)],
        )
        [place] = dashboard.places
        self.assertEqual(
            (place.session, place.pan_count, place.people, place.xp, place.average_rating),
            (self.s1, 2, 3, xp(self.old) + xp(self.new), 3.5),
        )

    def test_all_time(self):
        dashboard = Stats().of(ALL_TIME)

        self.assertEqual(dashboard.pans, [self.new, self.other, self.old])
        self.assertIn((NamedIngredient("Corn", FILL), 4.0), dashboard.top_rated)
        self.assertIn((NamedIngredient("Corn", FILL), 1), dashboard.most_used)
        self.assertEqual((dashboard.pan_count, dashboard.rating_count, dashboard.people), (3, 3, 2))
        self.assertEqual((dashboard.events, dashboard.standings, dashboard.places), ([], [], []))

    def test_a_partys_dashboard_spans_its_sessions(self):
        party = self.party()
        swap = self.event(self.s2, minutes_ago=2)
        elsewhere = self.make_session("elsewhere")
        self.make_pan(self.ana, elsewhere, [], minutes_ago=0)

        dashboard = Stats().of(PartyScope(party.id))

        self.assertEqual(dashboard.pans, [self.new, self.other, self.old])
        self.assertEqual(dashboard.events, [swap])
        self.assertEqual((dashboard.pan_count, dashboard.rating_count, dashboard.people), (3, 3, 2))
        self.assertEqual([(p.user.name, p.pan_count) for p in dashboard.standings], [("ben", 2), ("ana", 1)])
        self.assertEqual(
            [(place.session.key, place.pan_count, place.people) for place in dashboard.places],
            [("s1", 2, 2), ("s2", 1, 1)],
        )

    def test_a_closed_session_stays_among_the_places(self):
        party = self.party()
        self.s2.active = False
        db.session.commit()

        places = Stats().of(PartyScope(party.id)).places

        self.assertEqual([(place.session.key, place.session.active) for place in places], [("s1", True), ("s2", False)])

    def test_each_place_has_its_own_ingredient_of_the_hour(self):
        party = self.party()
        self.event(self.s2, 5, "ingredient_of_the_hour", {"ingredient_id": self.corn.id, "ingredient_name": "Corn"})

        places = Stats().of(PartyScope(party.id)).places

        self.assertEqual([place.ingredient_of_the_hour for place in places], [None, self.corn])

    def test_ingredients_merge_by_trimmed_name_ignoring_case_but_not_across_types(self):
        party = self.party()
        potatoes = self.make_ingredient(self.s2, " POTATO ")
        sauce = self.make_ingredient(self.s2, "potato", SAUCE)
        cold = self.make_pan(self.ben, self.s2, [potatoes, sauce])
        self.make_pan(self.ana, self.s2, [potatoes])
        self.rate((cold, self.ana, 1))

        dashboard = Stats().of(PartyScope(party.id))

        self.assertEqual(
            dashboard.most_used[:3],
            [
                (NamedIngredient("Potato", FILL), 4),
                (NamedIngredient("Aioli", SAUCE), 1),
                (NamedIngredient("Corn", FILL), 1),
            ],
        )
        self.assertIn((NamedIngredient("potato", SAUCE), 1), dashboard.most_used)
        self.assertIn((NamedIngredient("Potato", FILL), (5 + 2 + 1) / 3), dashboard.top_rated)
        self.assertIn((NamedIngredient("Leek", FILL), 2.0), dashboard.top_rated)

    def test_spellings_nobody_can_tell_apart_are_one_ingredient(self):
        for name in ("Ka\u0308se", "K\u00e4se", " K\u00e4\u200bse"):
            for _ in range(2):
                self.make_pan(self.ben, self.s2, [self.make_ingredient(self.s2, name)])

        self.assertEqual(Stats().of(ALL_TIME).most_used[0], (NamedIngredient("K\u00e4se", FILL), 6))

    def test_all_time_merges_ingredients_by_name_too(self):
        self.make_pan(self.ben, self.s2, [self.make_ingredient(self.s2, "potato")])

        self.assertEqual(Stats().of(ALL_TIME).most_used[0], (NamedIngredient("Potato", FILL), 3))

    def test_a_merged_ingredient_is_named_as_most_of_its_pans_had_it(self):
        lower = self.make_ingredient(self.s2, "potato")
        for _ in range(3):
            self.make_pan(self.ben, self.s2, [lower])

        self.assertEqual(Stats().of(ALL_TIME).most_used[0], (NamedIngredient("potato", FILL), 5))

    def test_only_the_thirty_newest_pans_of_a_session_ten_of_all_and_ten_ingredients_each(self):
        for minutes in range(20, 50):
            self.make_pan(self.ana, self.s1, [self.leek], minutes_ago=minutes)
        many = [self.make_ingredient(self.s1, f"Extra {n}") for n in range(10)]
        extra = self.make_pan(self.ana, self.s1, many, minutes_ago=60)
        self.rate((extra, self.ben, 3))

        session = Stats().of(SessionScope("s1"))

        self.assertEqual(len(session.pans), 30)
        self.assertEqual(session.pans[:2], [self.new, self.old])
        self.assertEqual(len(Stats().of(ALL_TIME).pans), 10)
        self.assertEqual((len(session.top_rated), len(session.most_used)), (10, 10))

    def test_a_sessions_feed_has_its_newest_events_even_dismissed_ones(self):
        events = [self.event(self.s1, 3), self.event(self.s1, 1), self.event(self.s2, 2)]
        EventRepository().dismiss_for_user(events[1].id, self.ana.id)
        db.session.commit()

        self.assertEqual(Stats().of(SessionScope("s1")).events, [events[1], events[0]])
        self.assertEqual(Stats().of(ALL_TIME).events, [])

    def test_an_unknown_session_or_party_has_only_the_leaderboard(self):
        for scope in (SessionScope("nope"), PartyScope(999)):
            with self.subTest(scope=scope):
                dashboard = Stats().of(scope)

                self.assertEqual(
                    (dashboard.pans, dashboard.top_rated, dashboard.places, dashboard.pan_count), ([], [], [], 0)
                )
                self.assertEqual(len(dashboard.leaderboard), 2)

    def test_reading_writes_nothing(self):
        party = self.party()
        self.event(self.s2, 5, "ingredient_of_the_hour", {"ingredient_id": self.corn.id, "ingredient_name": "Corn"})

        with self.recorded_writes() as writes:
            Stats().of(SessionScope("s1"))
            Stats().of(PartyScope(party.id))
            Stats().of(ALL_TIME)

        self.assertEqual(writes, [])
