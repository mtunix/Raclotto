from back.src.driver.database import db
from back.src.dto.pan import PanDto
from back.src.dto.stats import StatsDto
from back.src.entity.ingredient import IngredientType
from back.src.entity.rating import Rating
from back.src.interactor.parties import Parties
from back.src.interactor.permissions import Permissions
from back.src.repository.achievement_repository import AchievementRepository
from back.test.support import AppTest


class StatsApiTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana", color="#ff8800")
        self.ben = self.make_user("ben")
        self.s1 = self.make_session("s1", creator=self.ana)
        self.potato = self.make_ingredient(self.s1, "Potato", spicy=2, fish=True)
        self.aioli = self.make_ingredient(self.s1, "Aioli", IngredientType.SAUCE)
        self.old = self.make_pan(self.ana, self.s1, [self.potato, self.aioli], minutes_ago=10)
        self.new = self.make_pan(self.ben, self.s1, [self.potato], minutes_ago=1)
        db.session.add(Rating(rating=4, user_id=self.ana.id, pan_id=self.new.id, session_id=self.s1.id))
        self.ana.achievements.append(AchievementRepository().all()[0])
        db.session.commit()

    def test_a_sessions_dashboard_as_json(self):
        response = self.call("GET", "/stats", self.ana, query={"session_key": "s1"})

        self.assertEqual(response.status_code, 200, response.json)
        self.assertEqual(set(response.json), set(StatsDto.model_fields))
        stats = StatsDto.model_validate(response.json)
        db.session.refresh(self.new)
        self.assertEqual(stats.pans[0], PanDto.of(self.new, self.ben, Permissions(self.ana)))
        author = stats.pans[1].author
        assert author is not None
        self.assertEqual((author.name, author.color), ("ana", "#ff8800"))
        self.assertEqual(
            response.json["ingredients_top_rated"],
            [{"ingredient": {"name": "Potato", "type": 1}, "avg_rating": 4.0}],
        )
        self.assertEqual(
            response.json["ingredients_most_used"][0],
            {"ingredient": {"name": "Potato", "type": 1}, "pan_count": 2},
        )
        self.assertEqual(response.json["counters"], {"pan_count": 2, "rating_count": 1, "people": 2})
        self.assertEqual([(p.user.name, p.pan_count) for p in stats.standings], [("ana", 1), ("ben", 1)])
        self.assertEqual(
            response.json["places"],
            [
                {
                    "session": {
                        "id": self.s1.id,
                        "key": "s1",
                        "name": "s1",
                        "active": True,
                        "may_manage": True,
                    },
                    "pan_count": 2,
                    "people": 2,
                    "xp": stats.standings[0].xp + stats.standings[1].xp,
                    "average_rating": 4.0,
                    "ingredient_of_the_hour": None,
                }
            ],
        )
        self.assertEqual([(e.name, e.rank) for e in stats.leaderboard], [("ana", 1), ("ben", 2)])

    def test_a_partys_dashboard_and_all_times(self):
        s2 = self.make_session("s2", creator=self.ana)
        self.make_pan(self.ben, s2, [], minutes_ago=0)
        Parties().link(self.s1, s2)
        db.session.commit()

        assert self.s1.party is not None
        party = self.call("GET", "/stats", self.ana, query={"party_id": str(self.s1.party.id)})
        everything = self.call("GET", "/stats", self.ana)

        self.assertEqual(party.status_code, 200, party.json)
        self.assertEqual([place["session"]["key"] for place in party.json["places"]], ["s1", "s2"])
        self.assertEqual(party.json["counters"]["pan_count"], 3)
        self.assertEqual(everything.status_code, 200, everything.json)
        self.assertEqual((everything.json["places"], everything.json["standings"]), ([], []))

    def test_stats_need_auth_a_non_empty_key_and_at_most_one_scope(self):
        self.assertEqual(self.call("GET", "/stats").status_code, 401)
        response = self.call("GET", "/stats", self.ana, query={"session_key": ""})
        self.assertEqual(response.status_code, 400)
        self.assertEqual([e["source"]["pointer"] for e in response.json["errors"]], ["/query/session_key"])
        both = self.call("GET", "/stats", self.ana, query={"session_key": "s1", "party_id": "1"})
        self.assertEqual(both.status_code, 400)
        self.assertEqual(self.call("GET", "/stats", self.ana, query={"party_id": "x"}).status_code, 400)

    def test_an_unknown_party_has_only_the_leaderboard(self):
        response = self.call("GET", "/stats", self.ana, query={"party_id": "999"})

        self.assertEqual(response.status_code, 200)
        self.assertEqual((response.json["pans"], response.json["places"]), ([], []))
        self.assertEqual(len(response.json["leaderboard"]), 2)
