import io
import sqlite3
import tempfile
import unittest
from contextlib import closing, redirect_stderr, redirect_stdout
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from flask.globals import app_ctx
from sqlalchemy import select

from back.src import demo
from back.src.driver.app import App
from back.src.driver.clock import DEFAULT_TIMEZONE, use_timezone
from back.src.driver.database import db
from back.src.dto.event import EventDto
from back.src.entity.event import Event
from back.src.entity.pan import Pan
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.accounts import Accounts
from back.src.interactor.session_recap import SessionRecaps
from back.src.interactor.stats import ALL_TIME, PartyScope, Stats


def _table(file: Path, name: str) -> None:
    with closing(sqlite3.connect(file)) as connection:
        connection.execute(f"CREATE TABLE {name} (id INTEGER)")


def _told() -> dict[str, Any]:
    """What the evening is made of, without what every run draws anew (times, keys, codes) or Easter brings."""
    names = {user.id: user.name for user in db.session.scalars(select(User))}
    return {
        "people": [
            (user.name, user.experience_points, sorted({each.key or "" for each in user.achievements} - {"easter_egg"}))
            for user in db.session.scalars(select(User).order_by(User.id))
        ],
        "pans": [
            (
                pan.name,
                names[pan.user_id],
                sorted(ingredient.id for ingredient in pan.ingredients),
                [(names[rating.user_id], rating.rating) for rating in pan.ratings],
            )
            for pan in db.session.scalars(select(Pan).order_by(Pan.id))
        ],
        "events": [
            [event.event_type for event in session.events]
            for session in db.session.scalars(select(RaclottoSession).order_by(RaclottoSession.id))
        ],
    }


# In Berlin 02:00 to 03:00 doesn't exist that night, and the evening would span it. It is Easter Sunday, too.
CLOCKS_CHANGE = datetime(2027, 3, 28, 3, 10)


class DemoTest(unittest.TestCase):
    """The evening of two dates, filled in the same place, next to a real database that the environment names."""

    folder: Path
    real: Path
    real_before: bytes
    spring: dict[str, Any]
    winter: dict[str, Any]
    app: App

    @classmethod
    def setUpClass(cls):
        directory = tempfile.TemporaryDirectory()
        cls.addClassCleanup(directory.cleanup)
        cls.folder = Path(directory.name)
        cls.real = cls.folder / "raclotto.db"
        _table(cls.real, "guests")
        cls.real_before = cls.real.read_bytes()
        cls.spring = cls.fill(CLOCKS_CHANGE)
        cls.winter = cls.fill(datetime(2026, 12, 5, 23, 0))
        cls.app = App("raclotto-test-demo", db, demo.config({}, cls.folder / demo.DATABASE))
        app_ctx.pop()

    @classmethod
    def fill(cls, ends: datetime) -> dict[str, Any]:
        with redirect_stdout(io.StringIO()):
            assert demo.main({"RACLOTTO_DATABASE_URL": f"sqlite:///{cls.real}"}, cls.folder, ends) == 0
        told = _told()
        db.session.remove()
        db.engine.dispose()
        app_ctx.pop()
        return told

    def setUp(self):
        context = self.app.app_context()
        context.push()
        self.addCleanup(context.pop)
        self.addCleanup(db.engine.dispose)
        self.addCleanup(db.session.remove)

    def session(self, name: str) -> RaclottoSession:
        return db.session.scalars(select(RaclottoSession).filter_by(name=name)).one()

    def test_the_evening_is_the_same_each_time_even_when_the_clocks_change(self):
        self.assertEqual(self.spring, self.winter)

    def test_the_database_the_environment_names_stays_as_it_is(self):
        self.assertEqual(self.real.read_bytes(), self.real_before)
        self.assertEqual({file.name for file in self.folder.glob("raclotto.db*")}, {"raclotto.db"})

    def test_the_partys_dashboard_has_everything_to_show(self):
        party = self.session("Raclette bei Anna").party
        assert party is not None

        dashboard = Stats().of(PartyScope(party.id))

        self.assertEqual([place.session.name for place in dashboard.places], ["Raclette bei Anna", "Raclette bei Hugo"])
        self.assertTrue(all(place.pan_count and place.average_rating for place in dashboard.places))
        self.assertGreaterEqual(dashboard.people, 7)
        self.assertGreater(dashboard.rating_count, 50)
        self.assertGreater(dashboard.standings[0].xp, 0)
        self.assertTrue(dashboard.top_rated)
        self.assertTrue(dashboard.most_used)
        self.assertTrue(
            {"round", "pan_swap", "twin_pan", "ingredient_of_the_hour", "cheer"}
            <= {event.event_type for event in dashboard.events}
        )
        self.assertTrue(Stats().of(ALL_TIME).leaderboard)

    def test_whatever_was_announced_says_what_its_type_promises(self):
        events = db.session.scalars(select(Event)).all()

        told = [EventDto.of(event).root for event in events]

        self.assertEqual([event.event_type for event in told], [event.event_type for event in events])
        for event in told:
            with self.subTest(event_type=event.event_type):
                self.assertIsNotNone(event.data)

    def test_last_weeks_session_is_closed_with_a_recap(self):
        session = self.session("Probeessen")

        recap = SessionRecaps().of(session)

        self.assertFalse(session.active)
        self.assertIsNotNone(recap.best_pan)
        self.assertIsNotNone(recap.worst_pan)
        self.assertEqual(len(recap.participants), 4)

    def test_somebody_without_a_phone_avoids_an_allergen_and_got_pans(self):
        gerda = db.session.scalars(select(User).filter_by(seated=True)).one()
        pans = db.session.scalars(select(Pan).filter_by(user_id=gerda.id)).all()

        self.assertEqual(len(pans), 2)
        for ingredient in (ingredient for pan in pans for ingredient in pan.ingredients):
            self.assertTrue(ingredient.allergens_checked and not ingredient.lactose, ingredient.name)
        checked = {ingredient.allergens_checked for ingredient in self.session("Raclette bei Anna").ingredients}
        self.assertEqual(checked, {True, False})

    def test_everybody_with_a_phone_signs_in_and_shows_a_picture(self):
        for name in ("Anna", "Ben", "Clara", "David", "Emma", "Hugo", "Ines"):
            with self.subTest(name=name):
                self.assertIsNotNone(Accounts().sign_in(name, demo.PASSWORD).picture_key)

    def test_two_pans_have_a_photo(self):
        self.assertEqual(len(db.session.scalars(select(Pan).where(Pan.photo_key.is_not(None))).all()), 2)


class SteadyClocksTest(unittest.TestCase):
    def test_nothing_spans_a_clock_change(self):
        self.addCleanup(use_timezone, DEFAULT_TIMEZONE)
        use_timezone("Europe/Berlin")
        length = timedelta(minutes=158)
        for ends, begin in (
            (datetime(2027, 3, 28, 1, 59), datetime(2027, 3, 27, 23, 21)),
            (datetime(2027, 3, 28, 3, 10), datetime(2027, 3, 27, 22, 32)),
            (datetime(2027, 3, 28, 5, 37), datetime(2027, 3, 27, 22, 59)),
            (datetime(2027, 3, 28, 5, 38), datetime(2027, 3, 28, 3, 0)),
            (datetime(2026, 10, 25, 1, 59), datetime(2026, 10, 24, 23, 21)),
            (datetime(2026, 10, 25, 2, 10), datetime(2026, 10, 24, 22, 32)),
            (datetime(2026, 10, 25, 2, 10, fold=1), datetime(2026, 10, 24, 22, 32)),
            (datetime(2026, 10, 25, 5, 38), datetime(2026, 10, 25, 3, 0)),
        ):
            with self.subTest(ends=ends, fold=ends.fold):
                self.assertEqual(demo._begin(ends, length), begin)


class NotTheDemoTest(unittest.TestCase):
    """What lies in the demo's place is replaced only if the demo put it there."""

    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.folder = Path(directory.name)
        self.file = self.folder / demo.DATABASE

    def refused(self) -> str:
        with redirect_stderr(io.StringIO()) as error:
            self.assertEqual(demo.main({}, self.folder), 1)
        return error.getvalue()

    def test_leaves_another_database_alone(self):
        _table(self.file, "guests")
        before = self.file.read_bytes()

        self.assertIn("is no demo", self.refused())
        self.assertEqual(self.file.read_bytes(), before)

    def test_leaves_what_is_no_database_alone(self):
        self.file.write_text("Shopping: cheese, potatoes, more cheese." * 5)

        self.assertIn("is no database", self.refused())
        self.assertTrue(self.file.read_text().startswith("Shopping"))

    def test_follows_no_link_to_a_database(self):
        real = self.folder / "raclotto.db"
        _table(real, "guests")
        self.file.symlink_to(real)
        before = real.read_bytes()

        self.assertIn("is a link", self.refused())
        self.assertEqual(real.read_bytes(), before)

    def test_leaves_a_demo_alone_that_a_server_has_open(self):
        with closing(sqlite3.connect(self.file)) as connection:
            connection.execute(f"PRAGMA application_id = {demo.MARK}")
            connection.execute("PRAGMA journal_mode = WAL")
            connection.execute("CREATE TABLE guests (id INTEGER)")

            self.assertIn("is in use", self.refused())
            self.assertEqual(connection.execute("SELECT count(*) FROM guests").fetchone(), (0,))


if __name__ == "__main__":
    unittest.main()
