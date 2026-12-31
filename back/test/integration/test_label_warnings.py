"""Who hears that an ingredient of a pan they may be eating turned out to contain what they avoid."""

from datetime import datetime, timedelta

from back.src.driver.clock import use_timezone
from back.src.driver.database import db
from back.src.entity.event import Event
from back.src.entity.pan import Pan
from back.src.entity.user import User
from back.src.interactor.event_evaluators.trades import told_to_take_from, trade_between
from back.src.interactor.events import Events
from back.src.interactor.ingredient_catalog import CatalogItem, IngredientCatalog
from back.src.interactor.label_warnings import LabelWarnings
from back.src.interactor.sessions import Sessions
from back.test.support import AppTest, trade_data


class LabelWarningsTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.nora = self.make_user("nora", nuts=False, egg=False)
        self.session = self.make_session("s1", creator=self.ana)
        for user in (self.ana, self.nora):
            Sessions().join(user, self.session)
        self.leek = self.make_ingredient(self.session, "Leek", allergens_checked=True)
        self.aioli = self.make_ingredient(self.session, "Aioli", allergens_checked=True)
        self.catalog = IngredientCatalog()

    def warnings(self, user: User) -> list[dict]:
        db.session.commit()
        answer = self.call("GET", "/events", user, query={"session_key": "s1"})
        self.assertEqual(answer.status_code, 200, answer.json)
        return [event["data"] for event in answer.json if event["event_type"] == "allergen_added"]

    def add_egg(self) -> None:
        self.catalog.update(self.ana, self.aioli, {"egg": True, "gluten": True})

    def test_whoever_avoids_it_hears_what_was_added_to_what_and_in_which_pan(self):
        self.make_pan(self.nora, self.session, [self.leek, self.aioli], minutes_ago=5)

        self.add_egg()

        self.assertEqual(
            self.warnings(self.nora), [{"ingredient_name": "Aioli", "allergens": ["egg"], "pan_name": "pan"}]
        )

    def test_nobody_else_learns_of_it(self):
        self.make_pan(self.nora, self.session, [self.aioli])
        self.make_pan(self.ana, self.session, [self.aioli])

        self.add_egg()

        self.assertEqual(self.warnings(self.ana), [])
        [event] = db.session.query(Event).all()
        feed = self.call("GET", "/stats", self.ana, query={"session_key": "s1"}).json["events"]
        self.assertEqual(feed, [])
        self.assertEqual(self.call("POST", f"/events/{event.id}/dismiss", self.ana).status_code, 404)

    def test_it_waits_until_it_is_dismissed(self):
        self.make_pan(self.nora, self.session, [self.aioli])
        self.add_egg()
        [event] = db.session.query(Event).all()
        event.created_at -= timedelta(days=1)
        self.assertEqual(len(self.warnings(self.nora)), 1)

        self.assertEqual(self.call("POST", f"/events/{event.id}/dismiss", self.nora).status_code, 204)

        self.assertEqual(self.warnings(self.nora), [])

    def test_no_warning_without_something_new_that_they_avoid_in_a_pan_of_theirs(self):
        self.make_pan(self.nora, self.session, [self.leek])
        self.make_pan(self.nora, self.session, [self.aioli], minutes_ago=4 * 60)
        self.add_egg()
        self.make_pan(self.nora, self.session, [self.leek, self.aioli])

        for changes in ({"gluten": True}, {"name": "Lauch"}, {"available": False}, {"available": True}):
            self.catalog.update(self.ana, self.leek, changes)
        self.catalog.update(self.ana, self.aioli, {"egg": True})

        self.assertEqual(self.warnings(self.nora), [])

    def test_one_for_an_ingredient_however_many_pans_it_is_in(self):
        for minutes, name in ((9, "older"), (1, "newer")):
            self.make_pan(self.nora, self.session, [self.aioli], minutes_ago=minutes).name = name

        self.add_egg()

        self.assertEqual([warning["pan_name"] for warning in self.warnings(self.nora)], ["newer"])

    def test_whoever_was_to_take_the_pan_in_a_trade_hears_too(self):
        anas = self.make_pan(self.ana, self.session, [self.aioli], minutes_ago=2)
        noras = self.make_pan(self.nora, self.session, [self.leek], minutes_ago=1)
        for event_type, first, second in (("pan_swap", anas, noras), ("sauce_roulette", noras, anas)):
            with self.subTest(event_type=event_type):
                db.session.query(Event).delete()
                self.aioli.egg = False
                self.announce_trade(event_type, first, second)

                self.add_egg()

                self.assertEqual([warning["pan_name"] for warning in self.warnings(self.nora)], ["pan"])

    def test_a_trade_counts_by_its_ids_whatever_else_is_missing(self):
        anas = self.make_pan(self.ana, self.session, [self.aioli], minutes_ago=2)
        noras = self.make_pan(self.nora, self.session, [self.leek], minutes_ago=1)
        self.announce_trade("pan_swap", anas, noras)
        [swap] = db.session.query(Event).all()
        swap.data = {key: value for key, value in (swap.data or {}).items() if key.endswith("_id")}
        db.session.commit()

        self.assertEqual(told_to_take_from(anas), {self.nora.id})
        self.assertIsNone(trade_between(anas, noras))

    def announce_trade(self, event_type: str, first: Pan, second: Pan) -> None:
        db.session.add(
            Event(
                session_id=self.session.id,
                event_type=event_type,
                message="",
                data=trade_data(first, second),
                created_at=datetime.now(),
            )
        )
        db.session.commit()

    def test_whoever_runs_the_session_hears_for_somebody_without_a_phone(self):
        self.nora.seated = True
        self.make_pan(self.nora, self.session, [self.aioli])

        self.add_egg()

        [warning] = self.warnings(self.ana)
        self.assertEqual((warning["eater_name"], warning["allergens"]), ("nora", ["egg"]))

    def test_the_co_hosts_hear_too_in_case_its_creator_has_no_phone_at_hand(self):
        ben, cleo = self.make_user("ben"), self.make_user("cleo")
        for user in (ben, cleo):
            Sessions().join(user, self.session)
        Sessions().appoint_co_host(ben, self.session)
        self.nora.seated = True
        self.make_pan(self.nora, self.session, [self.aioli])

        self.add_egg()

        for user, eaters in ((self.ana, ["nora"]), (ben, ["nora"]), (cleo, [])):
            self.assertEqual([warning["eater_name"] for warning in self.warnings(user)], eaters, user.name)

    def test_the_co_hosts_hear_for_them_in_a_session_without_a_creator(self):
        self.session.created_by_user_id = None
        ben, root = self.make_user("ben"), self.make_user("root", is_admin=True)
        Sessions().join(ben, self.session)
        Sessions().appoint_co_host(ben, self.session)
        self.nora.seated = True
        self.make_pan(self.nora, self.session, [self.aioli])

        self.add_egg()

        self.assertEqual((len(self.warnings(ben)), self.warnings(root)), (1, []))

    def test_the_admins_hear_for_them_in_a_session_without_a_creator(self):
        self.session.created_by_user_id = None
        self.nora.seated = True
        self.ana.is_admin = True
        self.make_pan(self.nora, self.session, [self.aioli])

        self.add_egg()

        self.assertEqual([warning["eater_name"] for warning in self.warnings(self.ana)], ["nora"])

    def test_a_pan_from_before_the_clock_went_back_still_counts(self):
        """Rolled at 02:50, and twenty minutes later it is 02:10."""
        self.make_pan(self.nora, self.session, [self.aioli]).timestamp = datetime(2026, 10, 25, 2, 50)
        db.session.commit()
        self.addCleanup(use_timezone, self.app.config["TIMEZONE"])
        use_timezone("Europe/Berlin")
        warnings = LabelWarnings(clock=lambda: datetime(2026, 10, 25, 1, 10))

        warnings.allergens_added(self.session, {self.aioli: ("egg",)})

        self.assertEqual(len(self.warnings(self.nora)), 1)

    def test_an_import_warns_like_an_edit(self):
        self.make_pan(self.nora, self.session, [self.aioli])
        fields = {"name": "Aioli", "vegan": True, "egg": True}

        self.catalog.reimport(self.ana, self.session, [CatalogItem(fields, id=self.aioli.id)])

        self.assertEqual([warning["allergens"] for warning in self.warnings(self.nora)], [["egg"]])

    def test_the_egg_that_its_trait_adds_warns_too(self):
        self.make_pan(self.nora, self.session, [self.aioli])

        self.catalog.update(self.ana, self.aioli, {"traits": ["egg"]})

        self.assertEqual([warning["allergens"] for warning in self.warnings(self.nora)], [["egg"]])

    def test_it_goes_with_the_account_it_is_for(self):
        pan = self.make_pan(self.nora, self.session, [self.aioli])
        self.add_egg()
        [event] = db.session.query(Event).all()
        Events().dismiss(event.id, self.nora)
        db.session.delete(pan)
        db.session.commit()

        db.session.delete(self.nora)
        db.session.commit()

        self.assertEqual(db.session.query(Event).count(), 0)
