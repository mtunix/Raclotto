import shutil
import sqlite3
import tempfile
import unittest
from collections.abc import Callable
from contextlib import closing
from pathlib import Path

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config as AlembicConfig
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from flask import Flask
from flask.globals import app_ctx
from sqlalchemy import create_engine, event, text
from sqlalchemy.exc import IntegrityError

import back.src.entity  # noqa: F401  registers every model on the metadata
from back.src.backup import BackupError
from back.src.driver.app import App
from back.src.driver.config import ConfigInMemory
from back.src.driver.database import db
from back.src.driver.migrations import (
    SCRIPT_LOCATION,
    DatabaseTooNewError,
    ForeignKeyViolationError,
    SchemaDriftError,
    include_object,
    migrate,
)
from back.src.driver.seed_data import ACHIEVEMENTS
from back.src.entity.pan import Pan
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.test.pictures import PICTURE, chunk, data_url, exif, png, turned

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"


def _head() -> str:
    config = AlembicConfig()
    config.set_main_option("script_location", str(SCRIPT_LOCATION))
    head = ScriptDirectory.from_config(config).get_current_head()
    assert head is not None
    return head


def old_database(path: Path, rows: str) -> None:
    """A database as create_all built it at 3d9e6b2f4a10, stamped there, holding `rows`."""
    with sqlite3.connect(path) as connection:
        connection.executescript((FIXTURES / "schema_3d9e6b2f4a10.sql").read_text())
        connection.executescript(
            """
            CREATE TABLE alembic_version (version_num VARCHAR(32) NOT NULL PRIMARY KEY);
            INSERT INTO alembic_version VALUES ('3d9e6b2f4a10');
            """
        )
        connection.executescript(rows)
    connection.close()


def upgrade(path: Path, revision: str) -> None:
    _migrate(path, revision, command.upgrade)


def downgrade(path: Path, revision: str) -> None:
    _migrate(path, revision, command.downgrade)


def _migrate(path: Path, revision: str, migrate_to: Callable[[AlembicConfig, str], None]) -> None:
    engine = create_engine(f"sqlite:///{path}")
    with engine.begin() as migrating:
        config = AlembicConfig()
        config.set_main_option("script_location", str(SCRIPT_LOCATION))
        config.attributes["connection"] = migrating
        migrate_to(config, revision)
    engine.dispose()


class MigrateTest(unittest.TestCase):
    """Each test starts from a SQLite file shaped like a database from some point in history."""

    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.url = f"sqlite:///{Path(self.dir.name) / 'raclotto.db'}"
        self.app = Flask("migrate-test")
        self.app.config["SQLALCHEMY_DATABASE_URI"] = self.url
        db.init_app(self.app)
        self.ctx = self.app.app_context()
        self.ctx.push()

    def tearDown(self):
        db.session.remove()
        db.engine.dispose()
        self.ctx.pop()
        self.dir.cleanup()

    def given_database(self, *statements: str) -> None:
        """The current schema without migration history, then `statements` to age it."""
        engine = create_engine(self.url)
        with engine.begin() as connection:
            db.metadata.create_all(connection)
            for statement in statements:
                connection.execute(text(statement))
        engine.dispose()

    def query(self, sql: str) -> list:
        with db.engine.connect() as connection:
            return [tuple(row) for row in connection.execute(text(sql))]

    def test_a_new_database_is_created_and_stamped_at_head(self):
        migrate(db)

        self.assertIn(("label_en",), self.query("SELECT name FROM pragma_table_info('level')"))
        self.assertEqual(self.query("SELECT version_num FROM alembic_version"), [(_head(),)])

    def test_a_database_from_before_the_labels_gets_them_filled(self):
        self.given_database(
            "ALTER TABLE level DROP COLUMN label_en",
            "ALTER TABLE level DROP COLUMN label_de",
            "INSERT INTO level (name, required_experience) VALUES ('level.kaeseKnauserer', 100)",
            "INSERT INTO level (name, required_experience) VALUES ('level.custom', 50)",
        )

        migrate(db)

        self.assertEqual(
            self.query("SELECT name, label_en, label_de FROM level ORDER BY required_experience"),
            [
                ("level.custom", "level.custom", "level.custom"),
                ("level.kaeseKnauserer", "Cheese Miser", "Käse Knauserer"),
            ],
        )
        self.assertEqual(self.query("SELECT version_num FROM alembic_version"), [(_head(),)])

    def test_migrating_again_changes_nothing(self):
        self.given_database(
            "ALTER TABLE level DROP COLUMN label_en",
            "ALTER TABLE level DROP COLUMN label_de",
            "INSERT INTO level (name, required_experience) VALUES ('level.kaeseKnauserer', 100)",
        )
        migrate(db)
        db.engine.dispose()
        before = self.query("SELECT * FROM level")

        migrate(db)

        self.assertEqual(self.query("SELECT * FROM level"), before)
        self.assertEqual(self.query("SELECT version_num FROM alembic_version"), [(_head(),)])

    def test_an_unstamped_database_that_has_the_labels_keeps_its_own(self):
        self.given_database(
            "INSERT INTO level (name, label_en, label_de, required_experience) "
            "VALUES ('level.kaeseKnauserer', 'Renamed', 'Umbenannt', 100)",
        )

        migrate(db)

        self.assertEqual(self.query("SELECT label_en, label_de FROM level"), [("Renamed", "Umbenannt")])
        self.assertEqual(self.query("SELECT version_num FROM alembic_version"), [(_head(),)])

    def test_a_database_from_before_levels_gets_the_table(self):
        self.given_database("DROP TABLE level")

        migrate(db)

        columns = {row[0] for row in self.query("SELECT name FROM pragma_table_info('level')")}
        self.assertTrue({"name", "label_en", "label_de", "required_experience"} <= columns)

    def test_a_database_from_before_admins_makes_the_seeded_admin_one(self):
        self.given_database(
            'ALTER TABLE "user" DROP COLUMN is_admin',
            'ALTER TABLE "user" DROP COLUMN token_version',
            'INSERT INTO "user" (name, password, meat, vegetarian, vegan, fish, histamine, fructose, lactose, gluten, '
            "language, experience_points) VALUES ('admin', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0), "
            "('ana', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0)",
        )

        migrate(db)

        self.assertEqual(
            self.query('SELECT name, is_admin, token_version FROM "user" ORDER BY name'),
            [("admin", 1, 0), ("ana", 0, 0)],
        )
        self.assertEqual(self.query("SELECT version_num FROM alembic_version"), [(_head(),)])

    def test_a_glowing_card_keeps_its_glow_as_the_frames_effect(self):
        self.given_database(
            'ALTER TABLE "user" DROP COLUMN border_effect',
            'ALTER TABLE "user" ADD COLUMN glow_effect BOOLEAN',
            'INSERT INTO "user" (name, password, meat, vegetarian, vegan, fish, histamine, fructose, lactose, gluten, '
            "language, experience_points, is_admin, token_version, glow_effect) VALUES "
            "('ana', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0, 0, 0, 1), "
            "('ben', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0, 0, 0, 0), "
            "('cy', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0, 0, 0, NULL)",
        )

        migrate(db)

        self.assertEqual(
            self.query('SELECT name, border_effect FROM "user" ORDER BY name'),
            [("ana", "glow"), ("ben", "none"), ("cy", "none")],
        )

    def test_a_database_from_before_achievement_keys_gets_them_by_title_and_keeps_descriptions(self):
        self.given_database(
            "DROP INDEX ix_achievement_key",
            "ALTER TABLE achievement DROP COLUMN key",
            "ALTER TABLE achievement ADD COLUMN description VARCHAR",
            "ALTER TABLE achievement ADD COLUMN is_global BOOLEAN NOT NULL DEFAULT 1",
            "INSERT INTO achievement (title, description, value, hidden, is_global) VALUES "
            "('First Blood!', 'Esse die erste Pfanne', 10, 0, 0), ('First blood!', 'alt', 10, 0, 0), "
            "('First Blood!', 'doppelt', 10, 0, 0), ('Vanilla', 'Eine Zutat', 10, 0, 0)",
        )

        migrate(db)

        self.assertEqual(
            self.query("SELECT title, key FROM achievement ORDER BY id"),
            [("First Blood!", "first_blood"), ("First blood!", None), ("First Blood!", None), ("Vanilla", "vanilla")],
        )
        self.assertEqual(
            self.query("SELECT description FROM achievement ORDER BY id"),
            [("Esse die erste Pfanne",), ("alt",), ("doppelt",), ("Eine Zutat",)],
        )
        self.assertEqual(self.query("SELECT version_num FROM alembic_version"), [(_head(),)])

    def test_the_pans_of_a_database_from_before_hand_picking_count_as_rolled_and_neither_golden_nor_struck(self):
        old_database(
            Path(self.dir.name) / "raclotto.db",
            """
            INSERT INTO user (id, name, password, meat, vegetarian, vegan, fish, histamine, fructose, lactose,
                gluten, language, is_admin, token_version, experience_points)
                VALUES (1, 'ana', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0, 0, 0);
            INSERT INTO session (id, key, name, timestamp, active) VALUES (1, 's1', 's1', '2025-12-24', 1);
            INSERT INTO user_sessions (user_id, session_id, joined_at) VALUES (1, 1, '2025-12-24');
            INSERT INTO pan (id, user_id, timestamp, snacked, rolled_preparation_type, rolled_cheese, name,
                session_id) VALUES (1, 1, '2025-12-24', 0, 0, 0, 'old', 1);
            """,
        )

        migrate(db)

        self.assertEqual(self.query("SELECT name, hand_picked, golden, cheese_on_strike FROM pan"), [("old", 0, 0, 0)])
        self.assertEqual(self.query("SELECT user_id, last_pan_deleted_at FROM user_sessions"), [(1, None)])
        self.assertEqual(self.query("SELECT user_id, co_host FROM user_sessions"), [(1, 0)])
        self.assertEqual(self.query("SELECT version_num FROM alembic_version"), [(_head(),)])

    def test_an_event_config_gains_a_party_and_keeps_its_rows(self):
        path = Path(self.dir.name) / "raclotto.db"
        old_database(
            path,
            """
            INSERT INTO session (id, key, name, timestamp, active) VALUES (1, 's1', 's1', '2025-12-24', 1);
            INSERT INTO event_config (id, event_type, session_id, enabled, frequency_minutes)
                VALUES (1, 'pan_swap', 1, 0, 30);
            """,
        )
        upgrade(path, "8fa8e8e8aee6")

        upgrade(path, "fbc40cfa3340")

        with sqlite3.connect(path) as connection:
            rows = connection.execute("SELECT event_type, session_id, party_id, enabled FROM event_config").fetchall()
            keys = connection.execute("SELECT * FROM pragma_foreign_key_list('event_config')").fetchall()
        connection.close()
        self.assertEqual(rows, [("pan_swap", 1, None, 0)])
        self.assertIn(("party", "party_id", "id"), [(key[2], key[3], key[4]) for key in keys])

    def test_events_from_before_are_everybodys_and_a_downgrade_shows_nobody_a_private_one(self):
        path = Path(self.dir.name) / "raclotto.db"
        old_database(
            path,
            """
            INSERT INTO user (id, name, password, meat, vegetarian, vegan, fish, histamine, fructose, lactose,
                gluten, language, is_admin, token_version, experience_points)
                VALUES (1, 'ana', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0, 0, 500);
            INSERT INTO session (id, key, name, timestamp, active) VALUES (1, 's1', 's1', '2025-12-24', 1);
            INSERT INTO event (id, session_id, event_type, message, created_at)
                VALUES (1, 1, 'pan_swap', 'old', '2025-12-24');
            """,
        )

        upgrade(path, "a4c9d2e71b36")

        with sqlite3.connect(path) as connection:
            old = connection.execute("SELECT id, message, only_for_user_id FROM event").fetchall()
            connection.executescript(
                """
                INSERT INTO event (id, session_id, event_type, message, created_at, only_for_user_id)
                    VALUES (2, 1, 'allergen_added', 'private', '2025-12-24', 1);
                INSERT INTO user_event_dismissals (user_id, event_id) VALUES (1, 1), (1, 2);
                """
            )
        connection.close()
        self.assertEqual(old, [(1, "old", None)])

        downgrade(path, "f3a7c25e9b41")

        with sqlite3.connect(path) as connection:
            events = connection.execute("SELECT id, message FROM event").fetchall()
            dismissals = connection.execute("SELECT event_id FROM user_event_dismissals").fetchall()
        connection.close()
        self.assertEqual((events, dismissals), ([(1, "old")], [(1,)]))

    def test_pans_from_before_have_no_roll_id_and_a_downgrade_keeps_them(self):
        path = Path(self.dir.name) / "raclotto.db"
        old_database(
            path,
            """
            INSERT INTO user (id, name, password, meat, vegetarian, vegan, fish, histamine, fructose, lactose,
                gluten, language, is_admin, token_version, experience_points)
                VALUES (1, 'ana', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0, 0, 500);
            INSERT INTO session (id, key, name, timestamp, active) VALUES (1, 's1', 's1', '2025-12-24', 1);
            INSERT INTO pan (id, name, user_id, session_id, timestamp, rolled_preparation_type, rolled_cheese,
                snacked)
                VALUES (1, 'old', 1, 1, '2025-12-24', 0, 0, 0), (2, 'older', 1, 1, '2025-12-24', 0, 0, 0);
            """,
        )

        upgrade(path, "b7e3f1a59c24")

        with sqlite3.connect(path) as connection:
            pans = connection.execute("SELECT id, roll_id FROM pan ORDER BY id").fetchall()
            users = connection.execute("SELECT id, join_id_hash FROM user").fetchall()
            connection.execute("UPDATE pan SET roll_id = 'once' WHERE id = 1")
            with self.assertRaises(sqlite3.IntegrityError):
                connection.execute("UPDATE pan SET roll_id = 'once' WHERE id = 2")
        connection.close()
        self.assertEqual((pans, users), ([(1, None), (2, None)], [(1, None)]))

        downgrade(path, "a4c9d2e71b36")

        with sqlite3.connect(path) as connection:
            pans = connection.execute("SELECT name FROM pan ORDER BY id").fetchall()
        connection.close()
        self.assertEqual(pans, [("old",), ("older",)])

    def test_a_pan_gains_the_level_it_reached_unknown_for_the_old_ones(self):
        path = Path(self.dir.name) / "raclotto.db"
        old_database(
            path,
            """
            INSERT INTO user (id, name, password, meat, vegetarian, vegan, fish, histamine, fructose, lactose,
                gluten, language, is_admin, token_version, experience_points)
                VALUES (1, 'ana', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0, 0, 500);
            INSERT INTO session (id, key, name, timestamp, active) VALUES (1, 's1', 's1', '2025-12-24', 1);
            INSERT INTO pan (id, user_id, timestamp, snacked, rolled_preparation_type, rolled_cheese, name,
                session_id) VALUES (1, 1, '2025-12-24', 1, 0, 0, 'old', 1);
            INSERT INTO rating (id, user_id, pan_id, session_id, rating) VALUES (1, 1, 1, 1, 4);
            """,
        )
        upgrade(path, "cbe26c071f53")

        upgrade(path, "7d2b9e4f6a18")

        with sqlite3.connect(path) as connection:
            pans = connection.execute("SELECT id, name, snacked, reached_level_id FROM pan").fetchall()
            ratings = connection.execute("SELECT pan_id, rating FROM rating").fetchall()
            keys = connection.execute("SELECT * FROM pragma_foreign_key_list('pan')").fetchall()
        connection.close()
        self.assertEqual(pans, [(1, "old", 1, None)])
        self.assertEqual(ratings, [(1, 4.0)])
        self.assertEqual(
            sorted((key[3], key[2], key[4]) for key in keys),
            [
                ("preparation_type_id", "preparation_type", "id"),
                ("reached_level_id", "level", "id"),
                ("session_id", "session", "id"),
                ("user_id", "user", "id"),
            ],
        )

    def test_pans_gain_photos_of_which_each_has_one_at_most(self):
        path = Path(self.dir.name) / "raclotto.db"
        old_database(path, "")
        upgrade(path, "a7d3f09c5b12")

        upgrade(path, "b83e5d7a1c60")

        with sqlite3.connect(path) as connection:
            connection.execute("INSERT INTO pan_photo (pan_id, key, created_at, content) VALUES (1, 'a', '', x'ff')")
            with self.assertRaises(sqlite3.IntegrityError):
                connection.execute(
                    "INSERT INTO pan_photo (pan_id, key, created_at, content) VALUES (1, 'b', '', x'ff')"
                )
            keys = connection.execute("SELECT * FROM pragma_foreign_key_list('pan_photo')").fetchall()
        connection.close()
        self.assertEqual([(key[3], key[2], key[4]) for key in keys], [("pan_id", "pan", "id")])

    def test_a_session_gains_one_bingo_game_at_most_and_a_user_one_card_in_it(self):
        path = Path(self.dir.name) / "raclotto.db"
        old_database(path, "")
        upgrade(path, "c6d2a8f4b103")

        upgrade(path, "29c429301a68")

        games = "INSERT INTO bingo_game (session_id, key, labels, marked) VALUES (1, 'a', '[]', '[]')"
        cards = "INSERT INTO bingo_card (game_id, user_id, labels, dealt_turn) VALUES (1, 1, '[]', 0)"
        with sqlite3.connect(path) as connection:
            for insert in (games, cards):
                connection.execute(insert)
                with self.assertRaises(sqlite3.IntegrityError):
                    connection.execute(insert)
            keys = {
                table: connection.execute(f"SELECT * FROM pragma_foreign_key_list('{table}')").fetchall()
                for table in ("bingo_game", "bingo_card")
            }
            turns = connection.execute("SELECT turn FROM bingo_game").fetchall()
        connection.close()
        self.assertEqual(turns, [(0,)])
        self.assertEqual(
            {table: sorted((key[3], key[2], key[4]) for key in found) for table, found in keys.items()},
            {
                "bingo_game": [("session_id", "session", "id")],
                "bingo_card": [("game_id", "bingo_game", "id"), ("user_id", "user", "id")],
            },
        )

    def test_a_running_bingo_goes_on_five_by_five_and_only_larger_games_go_with_a_downgrade(self):
        path = Path(self.dir.name) / "raclotto.db"
        old_database(
            path,
            """
            INSERT INTO user (id, name, password, meat, vegetarian, vegan, fish, histamine, fructose, lactose,
                gluten, language, is_admin, token_version, experience_points)
                VALUES (1, 'ana', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0, 0, 500);
            INSERT INTO session (id, key, name, timestamp, active)
                VALUES (1, 's1', 's1', '2025-12-24', 1), (2, 's2', 's2', '2025-12-24', 1);
            """,
        )
        upgrade(path, "5008285bb0df")
        with closing(sqlite3.connect(path)) as connection, connection:
            connection.executescript(
                """
                INSERT INTO bingo_game (id, session_id, key, turn, labels, marked)
                    VALUES (1, 1, 'a', 3, '["x"]', '[2]');
                INSERT INTO bingo_card (id, game_id, user_id, labels, dealt_turn, won_turn)
                    VALUES (1, 1, 1, '[0]', 1, 2);
                """
            )

        def stored() -> tuple[list[tuple[object, ...]], list[tuple[object, ...]]]:
            with closing(sqlite3.connect(path)) as connection:
                return (
                    connection.execute("SELECT id, session_id, key, turn, labels, marked FROM bingo_game").fetchall(),
                    connection.execute("SELECT * FROM bingo_card").fetchall(),
                )

        before = stored()
        upgrade(path, "b7e31f5a9c84")

        with closing(sqlite3.connect(path)) as connection, connection:
            self.assertEqual(connection.execute("SELECT size FROM bingo_game").fetchall(), [(5,)])
            self.assertEqual(stored(), before)
            connection.executescript(
                """
                INSERT INTO bingo_game (id, session_id, key, labels, marked, size) VALUES (2, 2, 'b', '[]', '[]', 7);
                INSERT INTO bingo_card (game_id, user_id, labels, dealt_turn) VALUES (2, 1, '[]', 0);
                """
            )

        downgrade(path, "5008285bb0df")
        self.assertEqual(stored(), before)
        upgrade(path, "b7e31f5a9c84")
        self.assertEqual(stored(), before)

    def test_a_user_leaves_out_an_ingredient_once(self):
        path = Path(self.dir.name) / "raclotto.db"
        old_database(path, "")
        upgrade(path, "29c429301a68")

        upgrade(path, "284ed264e714")

        with sqlite3.connect(path) as connection:
            insert = "INSERT INTO user_left_out_ingredient (user_id, ingredient_id) VALUES (1, 1)"
            connection.execute(insert)
            with self.assertRaises(sqlite3.IntegrityError):
                connection.execute(insert)
            keys = connection.execute("SELECT * FROM pragma_foreign_key_list('user_left_out_ingredient')").fetchall()
        connection.close()
        self.assertEqual(
            sorted((key[3], key[2], key[4]) for key in keys),
            [("ingredient_id", "ingredient", "id"), ("user_id", "user", "id")],
        )

    def test_an_old_database_gains_displays_with_a_token_and_a_code_of_their_own(self):
        path = Path(self.dir.name) / "raclotto.db"
        old_database(path, "")
        upgrade(path, "6ace4b2dbeaa")

        upgrade(path, "5008285bb0df")

        with sqlite3.connect(path) as connection:
            insert = "INSERT INTO display (token_hash, code) VALUES (?, ?)"
            connection.executemany(insert, [("a", "ACDEFH"), ("b", None), ("c", None)])
            for taken in (("a", None), ("d", "ACDEFH")):
                with self.assertRaises(sqlite3.IntegrityError):
                    connection.execute(insert, taken)
            keys = connection.execute("SELECT * FROM pragma_foreign_key_list('display')").fetchall()
        connection.close()
        self.assertEqual(
            sorted((key[3], key[2], key[4]) for key in keys),
            [("paired_by_user_id", "user", "id"), ("session_id", "session", "id")],
        )

    def test_the_revision_adds_parties_whose_sessions_reference_both(self):
        path = Path(self.dir.name) / "raclotto.db"
        old_database(path, "")
        upgrade(path, "0384dc9c6d61")

        upgrade(path, "8fa8e8e8aee6")

        with sqlite3.connect(path) as connection:
            keys = connection.execute("SELECT * FROM pragma_foreign_key_list('party_session')").fetchall()
        connection.close()
        self.assertEqual(
            sorted((key[3], key[2], key[4]) for key in keys),
            [("party_id", "party", "id"), ("session_id", "session", "id")],
        )

    def test_other_missing_columns_stop_startup_with_their_names(self):
        self.given_database('ALTER TABLE "user" DROP COLUMN border_style')

        with self.assertRaises(SchemaDriftError) as raised:
            migrate(db)

        self.assertIn("user.border_style", str(raised.exception))


class RetiredColumnsTest(unittest.TestCase):
    """A database from before pan.snacked, achievement.is_global and the insult table left the models keeps them."""

    # The revision before that, and the one the deployed databases were at.
    REVISIONS = ("1e2e43eb5cf6", "3d9e6b2f4a10")

    def given_database_at(self, revision: str) -> None:
        """The schema create_all built at 3d9e6b2f4a10, with old rows, upgraded to `revision`."""
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "raclotto.db"
        old_database(
            self.path,
            """
            INSERT INTO user (id, name, password, meat, vegetarian, vegan, fish, histamine, fructose, lactose,
                gluten, language, is_admin, token_version, experience_points)
                VALUES (1, 'ana', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0, 0, 0);
            INSERT INTO session (id, key, name, timestamp, active) VALUES (1, 's1', 's1', '2025-12-24', 1);
            INSERT INTO pan (id, user_id, timestamp, snacked, rolled_preparation_type, rolled_cheese, name,
                session_id) VALUES (1, 1, '2025-12-24', 1, 0, 0, 'old', 1);
            INSERT INTO achievement (title, description, value, hidden, is_global)
                VALUES ('King of the Sauce', 'old', 1, 0, 0);
            INSERT INTO insult (title) VALUES ('Lauch');
            """,
        )
        upgrade(self.path, revision)

    def start(self) -> App:
        config = type("Config", (ConfigInMemory,), {"SQLALCHEMY_DATABASE_URI": f"sqlite:///{self.path}"})
        app = App("retired-columns-test", db, config)
        # App() leaves its startup context pushed; the test brings its own.
        app_ctx.pop()
        self.addCleanup(self.dispose, app)
        return app

    @staticmethod
    def dispose(app: Flask) -> None:
        with app.app_context():
            db.session.remove()
            db.engine.dispose()

    def query(self, sql: str) -> list:
        with sqlite3.connect(self.path) as connection:
            rows = connection.execute(sql).fetchall()
        connection.close()
        return rows

    def test_the_app_starts_seeds_achievements_and_inserts_pans_while_the_old_data_stays(self):
        for revision in self.REVISIONS:
            with self.subTest(revision=revision):
                self.given_database_at(revision)
                app = self.start()

                with app.app_context():
                    db.session.add(Pan(user_id=1, session_id=1, name="new"))
                    db.session.commit()
                    self.assertEqual(db.session.get_one(User, 1).name, "ana")
                    self.assertEqual(db.session.get_one(RaclottoSession, 1).key, "s1")

                self.assertEqual(self.query("SELECT name, snacked FROM pan ORDER BY id"), [("old", 1), ("new", 0)])
                self.assertEqual(self.query("SELECT COUNT(*) FROM achievement"), [(len(ACHIEVEMENTS),)])
                self.assertEqual(
                    self.query("SELECT DISTINCT key = 'king_of_the_sauce', is_global FROM achievement ORDER BY 1"),
                    [(0, 1), (1, 0)],
                )
                self.assertEqual(
                    self.query("SELECT description FROM achievement WHERE key = 'king_of_the_sauce'"), [("old",)]
                )
                self.assertEqual(self.query("SELECT title FROM insult"), [("Lauch",)])
                self.assertEqual(self.query("SELECT version_num FROM alembic_version"), [(_head(),)])

    def test_autogenerate_proposes_no_drop(self):
        self.given_database_at(self.REVISIONS[0])
        self.start()

        engine = create_engine(f"sqlite:///{self.path}")
        with engine.connect() as connection:
            context = MigrationContext.configure(connection, opts={"include_object": include_object})
            self.assertEqual(compare_metadata(context, db.metadata), [])
        engine.dispose()


class OrphanCleanupTest(unittest.TestCase):
    """Rows the API left pointing at deleted sessions, pans or users go; optional references are cleared."""

    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "raclotto.db"
        old_database(
            self.path,
            """
            INSERT INTO level (id, name, label_en, label_de, required_experience) VALUES (1, 'l', 'l', 'l', 0);
            INSERT INTO user (id, name, password, meat, vegetarian, vegan, fish, histamine, fructose, lactose,
                gluten, language, is_admin, token_version, experience_points, level_id)
                VALUES (1, 'ana', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0, 0, 0, 1),
                       (2, 'ben', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0, 0, 0, 9);
            INSERT INTO achievement (id, title, value, hidden, is_global) VALUES (1, 'First Blood!', 10, 0, 0);
            -- Session 2 was deleted through the API, user 9 by hand.
            INSERT INTO session (id, key, name, timestamp, active, created_by_user_id)
                VALUES (1, 's1', 's1', '2025-12-24', 1, 1), (3, 's3', 's3', '2025-12-24', 1, 9);
            INSERT INTO preparation_type (id, name, session_id) VALUES (1, 'default', NULL), (2, 'own', 2);
            INSERT INTO ingredient (id, type, available, meat, vegetarian, vegan, fish, gluten, histamine, fructose,
                lactose, spicy, wildcard, sweet, name, session_id)
                VALUES (1, 'FILL', 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 'Potato', 1),
                       (2, 'FILL', 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 'Onion', 2);
            INSERT INTO pan (id, user_id, timestamp, snacked, preparation_type_id, rolled_preparation_type,
                rolled_cheese, name, session_id)
                VALUES (1, 1, '2025-12-24', 0, 2, 0, 0, 'kept', 1), (2, 1, '2025-12-24', 0, 1, 0, 0, 'orphan', 2),
                       (3, 9, '2025-12-24', 0, 1, 0, 0, 'authorless', 1);
            INSERT INTO pan_ingredients (pan_id, ingredient_id) VALUES (1, 1), (1, 7), (2, 2), (3, 1);
            INSERT INTO rating (id, rating, user_id, pan_id, session_id)
                VALUES (1, 4, 1, 1, 1), (2, 3, 1, 2, 2), (3, 5, 9, 1, 1), (4, 2, 2, 3, 1);
            INSERT INTO event (id, session_id, event_type, message, created_at)
                VALUES (1, 1, 'pan_swap', 'kept', '2025-12-24'), (2, 2, 'pan_swap', 'orphan', '2025-12-24');
            INSERT INTO user_event_dismissals (user_id, event_id) VALUES (1, 1), (1, 2), (9, 1);
            INSERT INTO event_config (id, event_type, session_id, enabled)
                VALUES (1, 'pan_swap', NULL, 1), (2, 'pan_swap', 1, 0), (3, 'pan_swap', 2, 0);
            INSERT INTO user_sessions (user_id, session_id, joined_at)
                VALUES (1, 1, '2025-12-24'), (1, 2, '2025-12-24'), (9, 1, '2025-12-24');
            INSERT INTO user_achievements (user_id, achievement_id) VALUES (1, 1), (9, 1), (1, 5);
            INSERT INTO user_achievement_progress (user_id, achievement_id, progress_value, updated_at)
                VALUES (1, 1, 1.0, '2025-12-24'), (9, 1, 1.0, '2025-12-24');
            INSERT INTO profile_picture_history (id, user_id, level_id, created_at, is_candidate)
                VALUES (1, 1, 1, '2025-12-24', 0), (2, 1, 9, '2025-12-24', 0), (3, 9, 1, '2025-12-24', 0);
            INSERT INTO invite_token (id, token, email, created_by_user_id, created_at, expires_at, is_used)
                VALUES (1, 'a', 'a@x', 1, '2025-12-24', '2025-12-31', 0),
                       (2, 'b', 'b@x', 9, '2025-12-24', '2025-12-31', 0);
            """,
        )

    def query(self, sql: str) -> list:
        with sqlite3.connect(self.path) as connection:
            rows = connection.execute(sql).fetchall()
        connection.close()
        return rows

    def test_rows_whose_parent_is_gone_are_deleted_with_their_dependants(self):
        with self.assertLogs("alembic.runtime.migration", "WARNING") as logged:
            upgrade(self.path, "head")

        self.assertEqual(self.query("PRAGMA foreign_key_check"), [])
        self.assertEqual(self.query("SELECT id FROM pan"), [(1,)])
        self.assertEqual(self.query("SELECT * FROM pan_ingredients"), [(1, 1)])
        self.assertEqual(self.query("SELECT id FROM rating"), [(1,)])
        self.assertEqual(self.query("SELECT id FROM ingredient"), [(1,)])
        self.assertEqual(self.query("SELECT id FROM event"), [(1,)])
        self.assertEqual(self.query("SELECT * FROM user_event_dismissals"), [(1, 1)])
        self.assertEqual(self.query("SELECT id FROM event_config ORDER BY id"), [(1,), (2,)])
        self.assertEqual(self.query("SELECT id FROM preparation_type"), [(1,)])
        self.assertEqual(self.query("SELECT user_id, session_id FROM user_sessions"), [(1, 1)])
        self.assertEqual(self.query("SELECT * FROM user_achievements"), [(1, 1)])
        self.assertEqual(self.query("SELECT user_id FROM user_achievement_progress"), [(1,)])
        self.assertEqual(self.query("SELECT id FROM invite_token"), [(1,)])
        self.assertEqual(self.query("SELECT id, level_id FROM profile_picture_history"), [(1, 1), (2, None)])
        self.assertEqual(self.query("SELECT id, level_id FROM user ORDER BY id"), [(1, 1), (2, None)])
        self.assertEqual(self.query("SELECT id, created_by_user_id FROM session ORDER BY id"), [(1, 1), (3, None)])
        self.assertEqual(self.query("SELECT preparation_type_id FROM pan"), [(None,)])
        self.assertIn(
            "WARNING:alembic.runtime.migration:Deleted 3 rows of pan_ingredients whose parent was gone",
            logged.output,
        )
        self.assertIn(
            "WARNING:alembic.runtime.migration:Cleared pan.preparation_type_id in 1 rows whose parent was gone",
            logged.output,
        )

    def test_a_sessions_preparation_types_get_their_foreign_key(self):
        upgrade(self.path, "head")

        self.assertEqual(
            [(row[2], row[3], row[4]) for row in self.query("PRAGMA foreign_key_list(preparation_type)")],
            [("session", "session_id", "id")],
        )

    def test_a_clean_database_logs_nothing(self):
        with sqlite3.connect(self.path) as connection:
            connection.executescript(
                "DELETE FROM user_event_dismissals; DELETE FROM user_achievements; "
                "DELETE FROM user_achievement_progress; DELETE FROM pan_ingredients; DELETE FROM rating; "
                "DELETE FROM user_sessions; DELETE FROM event; DELETE FROM event_config; DELETE FROM pan; "
                "DELETE FROM ingredient; DELETE FROM profile_picture_history; DELETE FROM invite_token; "
                "DELETE FROM preparation_type; UPDATE session SET created_by_user_id = NULL; "
                "UPDATE user SET level_id = NULL"
            )
        connection.close()

        with self.assertNoLogs("alembic.runtime.migration", "WARNING"):
            upgrade(self.path, "head")


class JoinCodesTest(unittest.TestCase):
    def test_every_session_gets_a_new_unique_join_code(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        path = Path(directory.name) / "raclotto.db"
        old_database(
            path,
            "INSERT INTO session (id, key, name, timestamp, active) VALUES "
            "(1, 's1', 's1', '2025-12-24', 1), (2, 's2', 's2', '2025-12-24', 0), (3, 's3', 's3', '2025-12-24', 1)",
        )
        upgrade(path, "9a4d2b7c1e35")
        with sqlite3.connect(path) as connection:
            exposed = dict(connection.execute("SELECT id, join_code FROM session").fetchall())
        connection.close()

        upgrade(path, "head")

        with sqlite3.connect(path) as connection:
            codes = dict(connection.execute("SELECT id, join_code FROM session").fetchall())
        connection.close()
        self.assertEqual(codes.keys(), exposed.keys())
        self.assertFalse(set(codes.values()) & set(exposed.values()), (codes, exposed))
        self.assertEqual(len(set(codes.values())), len(codes))
        self.assertTrue(all(len(code) == len(exposed[1]) for code in codes.values()), codes)


class PictureKeysTest(unittest.TestCase):
    def test_every_stored_picture_gets_an_address_of_its_own(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        path = Path(directory.name) / "raclotto.db"
        old_database(
            path,
            """
            INSERT INTO user (id, name, password, meat, vegetarian, vegan, fish, histamine, fructose, lactose,
                gluten, language, is_admin, token_version, experience_points)
                VALUES (1, 'ana', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0, 0, 0);
            INSERT INTO profile_picture_history (id, user_id, profile_picture, created_at, is_candidate) VALUES
                (1, 1, 'data:image/png;base64,aGk=', '2025-12-24', 1),
                (2, 1, 'data:image/png;base64,aGk=', '2025-12-24', 0),
                (3, 1, '/static/ana.png', '2025-12-24', 0), (4, 1, NULL, '2025-12-24', 0);
            """,
        )

        upgrade(path, "head")

        with sqlite3.connect(path) as connection:
            keys = dict(connection.execute("SELECT id, key FROM profile_picture_history").fetchall())
        connection.close()
        self.assertEqual((keys[3], keys[4]), (None, None))
        self.assertTrue(keys[1] and keys[2] and keys[1] != keys[2], keys)


class CleanPicturesTest(unittest.TestCase):
    """The first start after pictures began to be cleaned, on a database with older ones."""

    def test_the_first_start_copies_the_database_then_cleans_every_picture_in_it(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "raclotto.db"
            old_database(path, "")
            upgrade(path, "e5b1d94c7f20")
            camera = data_url(png(chunk(b"eXIf", exif(6)), chunk(b"tEXt", b"x\0" + b"SECRET" * 3000)))
            gif = data_url(b"GIF89a", "image/gif")
            with closing(sqlite3.connect(path)) as database, database:
                database.execute(
                    "INSERT INTO user (id, name, password, meat, vegetarian, vegan, fish, histamine, fructose, lactose,"
                    " gluten, language, is_admin, token_version, experience_points)"
                    " VALUES (1, 'ana', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0, 0, 0)"
                )
                database.executemany(
                    "INSERT INTO profile_picture_history (id, user_id, profile_picture, key, created_at, is_candidate)"
                    " VALUES (?, 1, ?, ?, '2026-01-01 20:15:00.000000', 0)",
                    [(1, camera, "one"), (2, PICTURE, "two"), (3, gif, "three"), (4, "/static/ana.png", None)],
                )

            class OnFile(ConfigInMemory):
                SQLALCHEMY_DATABASE_URI = f"sqlite:///{path}"

            for expected in (
                ["can't be cleaned", "Cleaned 2", "1 profile pictures"],
                ["can't be cleaned", "1 profile"],
            ):
                with self.assertLogs("back.src.interactor.profile_pictures", "WARNING") as logs:
                    app = App("clean-pictures-test", db, OnFile)
                # A new App also says that there is no key for the image model.
                about_pictures = [line for line in logs.output if "API_KEY" not in line]
                for part, line in zip(expected, about_pictures, strict=True):
                    self.assertIn(part, line)
                RetiredColumnsTest.dispose(app)

            cleaned = data_url(png(chunk(b"eXIf", turned(6))))
            with closing(sqlite3.connect(path)) as database:
                rows = database.execute(
                    "SELECT id, profile_picture, key, is_clean FROM profile_picture_history"
                ).fetchall()
            self.assertEqual([row[1] for row in rows], [cleaned, PICTURE, gif, "/static/ana.png"])
            self.assertEqual([(row[2], row[3]) for row in rows[1:]], [("two", 1), ("three", 0), (None, 0)])
            self.assertNotIn(rows[0][2], ("one", None))

            secret = camera[-2000:-1000].encode()
            for file in path.parent.glob("raclotto.db*"):
                self.assertNotIn(secret, file.read_bytes(), file.name)
            [copy] = (path.parent / "backups").glob("*.db")
            self.assertIn(secret, copy.read_bytes())


class StarsTest(unittest.TestCase):
    """Ratings were in an Integer column, which holds whole stars as integers and half stars as they are."""

    BEFORE = "c41d8e0b7a35"

    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "raclotto.db"
        old_database(
            self.path,
            """
            INSERT INTO user (id, name, password, meat, vegetarian, vegan, fish, histamine, fructose, lactose,
                gluten, language, is_admin, token_version, experience_points)
                VALUES (1, 'ana', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0, 0, 0),
                       (2, 'ben', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0, 0, 0);
            INSERT INTO session (id, key, name, timestamp, active) VALUES (3, 's3', 's3', '2025-12-24', 1);
            INSERT INTO pan (id, user_id, timestamp, snacked, rolled_preparation_type, rolled_cheese, name,
                session_id) VALUES (4, 1, '2025-12-24', 0, 0, 0, 'old', 3);
            INSERT INTO rating (id, rating, user_id, pan_id, session_id) VALUES (5, 4, 1, 4, 3), (6, 4.5, 2, 4, 3);
            """,
        )

    def query(self, sql: str) -> list:
        with sqlite3.connect(self.path) as connection:
            rows = connection.execute(sql).fetchall()
        connection.close()
        return rows

    def test_whole_and_half_stars_become_decimals_and_keep_their_references(self):
        upgrade(self.path, self.BEFORE)
        references = sorted(row[2:7] for row in self.query("PRAGMA foreign_key_list(rating)"))
        self.assertEqual(self.query("SELECT typeof(rating) FROM rating ORDER BY id"), [("integer",), ("real",)])

        upgrade(self.path, "head")

        self.assertEqual(
            self.query("SELECT id, rating, typeof(rating), user_id, pan_id, session_id FROM rating ORDER BY id"),
            [(5, 4.0, "real", 1, 4, 3), (6, 4.5, "real", 2, 4, 3)],
        )
        self.assertEqual(sorted(row[2:7] for row in self.query("PRAGMA foreign_key_list(rating)")), references)
        self.assertEqual([row[0] for row in references], ["pan", "session", "user"])

    def test_half_stars_survive_a_downgrade(self):
        upgrade(self.path, "head")
        engine = create_engine(f"sqlite:///{self.path}")
        with engine.begin() as migrating:
            config = AlembicConfig()
            config.set_main_option("script_location", str(SCRIPT_LOCATION))
            config.attributes["connection"] = migrating
            command.downgrade(config, self.BEFORE)
        engine.dispose()
        self.assertEqual(self.query("SELECT version_num FROM alembic_version"), [(self.BEFORE,)])
        self.assertEqual(self.query("SELECT rating FROM rating ORDER BY id"), [(4.0,), (4.5,)])

        upgrade(self.path, "head")

        self.assertEqual(self.query("SELECT rating FROM rating ORDER BY id"), [(4.0,), (4.5,)])


class AllergensTest(unittest.TestCase):
    """Nobody can tell an allergen that was checked and absent from a box nobody looked at."""

    BEFORE = "7d2b9e4f6a18"

    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "raclotto.db"
        old_database(
            self.path,
            """
            INSERT INTO user (id, name, password, meat, vegetarian, vegan, fish, histamine, fructose, lactose,
                gluten, language, is_admin, token_version, experience_points)
                VALUES (1, 'ana', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0, 0, 0),
                       (2, 'ben', 'x', 0, 1, 1, 0, 1, 1, 0, 1, 'de', 0, 0, 0);
            INSERT INTO session (id, key, name, timestamp, active) VALUES (3, 's3', 's3', '2025-12-24', 1);
            INSERT INTO ingredient (id, type, available, meat, vegetarian, vegan, fish, gluten, histamine, fructose,
                lactose, spicy, wildcard, sweet, name, session_id)
                VALUES (4, 'FILL', 1, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 'Bread', 3),
                       (5, 'SAUCE', 1, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 'Aioli', 3);
            INSERT INTO pan (id, user_id, timestamp, snacked, rolled_preparation_type, rolled_cheese, name,
                session_id) VALUES (6, 1, '2025-12-24', 0, 0, 0, 'old', 3);
            INSERT INTO pan_ingredients (pan_id, ingredient_id) VALUES (6, 4);
            """,
        )
        upgrade(self.path, self.BEFORE)

    def execute(self, sql: str) -> list:
        with closing(sqlite3.connect(self.path)) as connection, connection:
            connection.execute("PRAGMA foreign_keys = ON")
            return connection.execute(sql).fetchall()

    def test_every_ingredient_is_unchecked_and_keeps_what_it_contains(self):
        upgrade(self.path, "head")

        self.assertEqual(
            self.execute("SELECT name, gluten, nuts, egg, shellfish, allergens_checked FROM ingredient ORDER BY id"),
            [("Bread", 1, 0, 0, 0, 0), ("Aioli", 0, 0, 0, 0, 0)],
        )
        # No pan counts as rolled before its ingredients' labels changed.
        self.assertEqual(self.execute("SELECT DISTINCT label_since FROM ingredient"), [("1970-01-01 00:00:00",)])
        self.assertEqual(self.execute("SELECT pan_id, ingredient_id FROM pan_ingredients"), [(6, 4)])

    def test_ingredients_have_no_traits_until_someone_gives_them_some(self):
        upgrade(self.path, "head")

        self.assertEqual(self.execute("SELECT DISTINCT traits FROM ingredient"), [("[]",)])

    def test_users_keep_what_they_avoid_and_tolerate_the_allergens_nobody_asked_about(self):
        upgrade(self.path, "head")

        self.assertEqual(
            self.execute("SELECT name, lactose, nuts, egg, shellfish FROM user ORDER BY id"),
            [("ana", 1, 1, 1, 1), ("ben", 0, 1, 1, 1)],
        )

    def test_whoever_was_there_before_is_told_about_the_new_allergens(self):
        upgrade(self.path, "head")
        self.execute(
            "INSERT INTO user (id, name, password, meat, vegetarian, vegan, fish, histamine, fructose, lactose, gluten,"
            " language, is_admin, token_version, experience_points)"
            " VALUES (3, 'eve', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0, 0, 0)"
        )

        self.assertEqual(
            self.execute("SELECT name, allergen_notice_due FROM user ORDER BY id"), [("ana", 1), ("ben", 1), ("eve", 0)]
        )

    def test_nobody_from_before_counts_as_seated_without_a_phone(self):
        self.execute("UPDATE user SET password = NULL WHERE name = 'ben'")
        upgrade(self.path, "head")

        self.assertEqual(self.execute("SELECT DISTINCT seated FROM user"), [(0,)])

    def test_the_table_keeps_its_constraints(self):
        upgrade(self.path, "head")

        self.assertEqual(self.execute("PRAGMA foreign_key_check"), [])
        self.assertEqual(self.execute("PRAGMA integrity_check"), [("ok",)])
        for broken in ("meat = 1", "vegan = 0", "spicy = 4", "session_id = 99", "nuts = NULL", "traits = NULL"):
            with self.subTest(broken), self.assertRaises(sqlite3.IntegrityError):
                self.execute(f"UPDATE ingredient SET {broken} WHERE id = 4")

    def test_a_downgrade_drops_only_the_new_columns(self):
        before = self.execute("SELECT * FROM ingredient ORDER BY id")
        upgrade(self.path, "a7d3f09c5b12")
        downgrade(self.path, self.BEFORE)

        self.assertEqual(self.execute("SELECT * FROM ingredient ORDER BY id"), before)
        with self.assertRaises(sqlite3.IntegrityError):
            self.execute("UPDATE ingredient SET meat = 1 WHERE id = 4")


class ForeignKeysTest(unittest.TestCase):
    """The app migrates with foreign keys off, refuses a result that violates one, then enforces them."""

    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "raclotto.db"

    def start(self) -> App:
        config = type("Config", (ConfigInMemory,), {"SQLALCHEMY_DATABASE_URI": f"sqlite:///{self.path}"})
        app = App("foreign-keys-test", db, config)
        app_ctx.pop()
        self.addCleanup(RetiredColumnsTest.dispose, app)
        return app

    def test_an_old_database_whose_tables_are_rebuilt_upgrades_and_then_enforces_foreign_keys(self):
        old_database(
            self.path,
            """
            INSERT INTO user (id, name, password, meat, vegetarian, vegan, fish, histamine, fructose, lactose,
                gluten, language, is_admin, token_version, experience_points)
                VALUES (1, 'ana', 'x', 0, 1, 1, 0, 1, 1, 1, 1, 'de', 0, 0, 0);
            INSERT INTO session (id, key, name, timestamp, active) VALUES (1, 's1', 's1', '2025-12-24', 1);
            INSERT INTO preparation_type (id, name, session_id) VALUES (5, 'own', 1);
            INSERT INTO pan (id, user_id, timestamp, snacked, preparation_type_id, rolled_preparation_type,
                rolled_cheese, name, session_id) VALUES (1, 1, '2025-12-24', 0, 5, 1, 0, 'old', 1),
                (2, 1, '2025-12-24', 0, 5, 1, 0, 'orphan', 2);
            """,
        )

        app = self.start()

        with app.app_context():
            self.assertEqual(db.session.execute(text("PRAGMA foreign_keys")).scalar(), 1)
            self.assertEqual(db.session.execute(text("SELECT id, preparation_type_id FROM pan")).all(), [(1, 5)])
            db.session.add(Pan(user_id=1, session_id=2, name="nowhere"))
            with self.assertRaises(IntegrityError):
                db.session.commit()

    def test_a_new_database_enforces_foreign_keys(self):
        app = self.start()

        with app.app_context():
            self.assertEqual(db.session.execute(text("PRAGMA foreign_keys")).scalar(), 1)
            self.assertEqual(db.session.execute(text("PRAGMA foreign_key_check")).all(), [])

    def test_a_violation_left_after_the_revisions_stops_startup(self):
        engine = create_engine(f"sqlite:///{self.path}")
        with engine.begin() as connection:
            db.metadata.create_all(connection)
            connection.execute(text("CREATE TABLE alembic_version (version_num VARCHAR(32) NOT NULL PRIMARY KEY)"))
            connection.execute(text(f"INSERT INTO alembic_version VALUES ('{_head()}')"))
            connection.execute(
                text(
                    "INSERT INTO session (id, key, name, timestamp, active, created_by_user_id, join_code) "
                    "VALUES (1, 's1', 's1', '2025-12-24', 1, 9, 'j1')"
                )
            )
        engine.dispose()

        with self.assertRaises(ForeignKeyViolationError) as raised:
            self.start()

        self.assertIn("session", str(raised.exception))


class CopyBeforeMigratingTest(unittest.TestCase):
    """An existing database file is copied to `backups/` beside it before a revision changes it."""

    OLD = "3d9e6b2f4a10"

    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "raclotto.db"
        self.backups = Path(directory.name) / "backups"

    def start(self, url: str | None = None) -> None:
        """Starts the app on the database and stops it again."""
        config = type("Config", (ConfigInMemory,), {"SQLALCHEMY_DATABASE_URI": url or f"sqlite:///{self.path}"})
        app = App("copy-test", db, config)
        app_ctx.pop()
        RetiredColumnsTest.dispose(app)

    def given_old_database(self) -> None:
        old_database(
            self.path,
            "INSERT INTO session (id, key, name, timestamp, active) VALUES (1, 's1', 'Heiligabend', '2025-12-24', 1)",
        )

    def given_database_that_fails_to_migrate(self) -> None:
        """Past the revision that deletes orphans, with an orphan: the check after the revisions refuses it."""
        self.given_old_database()
        upgrade(self.path, "085bd0fc56df")
        self.execute("INSERT INTO user_sessions (user_id, session_id, joined_at) VALUES (9, 1, '2025-12-24')")

    def execute(self, statement: str) -> None:
        with sqlite3.connect(self.path) as connection:
            connection.execute(statement)
        connection.close()

    def query(self, sql: str, path: Path | None = None) -> list:
        with sqlite3.connect(path or self.path) as connection:
            rows = connection.execute(sql).fetchall()
        connection.close()
        return rows

    def copies(self) -> list[Path]:
        return sorted(self.backups.iterdir()) if self.backups.exists() else []

    def test_restoring_the_copy_brings_back_the_database_from_before_the_update(self):
        self.given_old_database()
        with self.assertLogs("back.src.driver.migrations", "WARNING") as logged:
            self.start()
        [copy] = self.copies()
        self.execute("UPDATE session SET name = 'after the update'")

        self.assertRegex(copy.name, rf"^raclotto\.\d{{8}}T\d{{6}}Z\.{self.OLD}\.db$")
        self.assertIn(str(copy), logged.output[0])
        self.assertEqual(self.query("PRAGMA integrity_check", copy), [("ok",)])
        # What the README tells operators to do.
        for suffix in ("-wal", "-shm"):
            self.path.with_name(self.path.name + suffix).unlink(missing_ok=True)
        shutil.copyfile(copy, self.path)
        self.assertEqual(self.query("SELECT version_num FROM alembic_version"), [(self.OLD,)])
        self.assertEqual(self.query("SELECT name FROM session"), [("Heiligabend",)])

        self.start()

        self.assertEqual(self.query("SELECT version_num FROM alembic_version"), [(_head(),)])
        self.assertEqual(self.query("SELECT name FROM session"), [("Heiligabend",)])

    def test_a_database_without_migration_history_is_copied_too(self):
        self.given_old_database()
        self.execute("DROP TABLE alembic_version")
        self.execute("ALTER TABLE level DROP COLUMN label_en")

        self.start()

        [copy] = self.copies()
        self.assertRegex(copy.name, r"\.unversioned\.db$")
        self.assertEqual(self.query("SELECT name FROM session", copy), [("Heiligabend",)])

    def test_the_copy_has_the_commits_still_in_the_wal(self):
        self.given_old_database()
        # An open connection, as a killed server leaves the file: closing it would fold the WAL in.
        killed = sqlite3.connect(self.path, isolation_level=None)
        self.addCleanup(killed.close)
        killed.execute("PRAGMA journal_mode = WAL")
        killed.execute("PRAGMA wal_autocheckpoint = 0")
        killed.execute("UPDATE session SET name = 'in the WAL'")

        self.start()

        [copy] = self.copies()
        self.assertEqual(self.query("SELECT name FROM session", copy), [("in the WAL",)])

    def test_the_copy_and_its_folder_are_private(self):
        self.given_old_database()

        self.start()

        [copy] = self.copies()
        self.assertEqual((self.backups.stat().st_mode & 0o777, copy.stat().st_mode & 0o777), (0o700, 0o600))

    def test_a_migration_that_keeps_failing_leaves_the_earlier_copies_and_adds_none(self):
        self.given_database_that_fails_to_migrate()
        self.backups.mkdir()
        earlier = [self.backups / f"raclotto.2020010{day}T000000Z.0123456789ab.db" for day in (1, 2, 3)]
        for file in earlier:
            file.touch()

        for _ in range(4):
            with self.assertRaises(ForeignKeyViolationError):
                self.start()

        self.assertEqual(self.copies(), earlier)
        self.assertEqual(self.query("SELECT version_num FROM alembic_version"), [("085bd0fc56df",)])

        self.execute("DELETE FROM user_sessions WHERE user_id = 9")
        self.start()

        self.assertEqual(self.copies()[:2], earlier[1:])
        self.assertEqual(len(self.copies()), 3)

    def migrate_with(self, listeners: dict[str, Callable[..., None]]) -> None:
        """Migrates, telling each listener about its event on the engine."""
        app = Flask("listening-test")
        app.config["SQLALCHEMY_DATABASE_URI"] = f"sqlite:///{self.path}"
        db.init_app(app)
        self.addCleanup(RetiredColumnsTest.dispose, app)
        with app.app_context():
            for name, listener in listeners.items():
                event.listen(db.engine, name, listener)
            migrate(db)

    def is_locked(self) -> bool:
        with closing(sqlite3.connect(self.path, timeout=0, isolation_level=None)) as other:
            try:
                other.execute("BEGIN IMMEDIATE")
            except sqlite3.OperationalError:
                return True
            other.execute("ROLLBACK")
            return False

    def test_no_other_process_can_write_between_the_copy_and_the_migration(self):
        self.given_old_database()
        locked_with_a_copy = []

        # Fires before each statement, a BEGIN included.
        def look(*_: object) -> None:
            if self.copies():
                locked_with_a_copy.append(self.is_locked())

        self.migrate_with({"before_cursor_execute": look})

        self.assertTrue(locked_with_a_copy)
        self.assertTrue(all(locked_with_a_copy), locked_with_a_copy)

    def test_the_copy_has_its_final_name_before_the_commit(self):
        self.given_old_database()
        before_commit: list[str] = []

        self.migrate_with({"commit": lambda _: before_commit.extend(copy.name for copy in self.copies())})

        self.assertEqual(before_commit, [copy.name for copy in self.copies()])
        self.assertRegex(before_commit[0], r"\.db$")

    def test_the_copy_of_a_failed_migration_goes_while_the_lock_is_held(self):
        self.given_database_that_fails_to_migrate()
        before_rollback = []

        with self.assertRaises(ForeignKeyViolationError):
            self.migrate_with({"rollback": lambda _: before_rollback.append((self.is_locked(), self.copies()))})

        self.assertEqual(before_rollback, [(True, [])])

    def test_the_copy_stays_when_the_migrated_database_lacks_a_column(self):
        self.given_old_database()
        self.execute("ALTER TABLE user DROP COLUMN border_style")

        with self.assertRaises(SchemaDriftError):
            self.start()

        self.assertEqual(self.query("SELECT version_num FROM alembic_version"), [(_head(),)])
        [copy] = self.copies()
        self.assertEqual(self.query("SELECT version_num FROM alembic_version", copy), [(self.OLD,)])

    def test_a_migration_that_cannot_commit_leaves_no_copy(self):
        self.given_old_database()

        def refuse(_: object) -> None:
            raise OSError("disk full")

        with self.assertRaisesRegex(OSError, "disk full"):
            self.migrate_with({"commit": refuse})

        self.assertEqual(self.copies(), [])
        self.assertEqual(self.query("SELECT version_num FROM alembic_version"), [(self.OLD,)])

    def test_a_database_that_cannot_be_copied_is_not_migrated(self):
        self.given_old_database()
        self.backups.write_text("in the way")

        with self.assertRaises(BackupError) as raised:
            self.start()

        self.assertIn(str(self.backups), str(raised.exception))
        self.assertEqual(self.query("SELECT version_num FROM alembic_version"), [(self.OLD,)])

    def test_a_new_an_up_to_date_and_an_in_memory_database_are_not_copied(self):
        self.start()
        self.start()
        self.start("sqlite://")

        self.assertFalse(self.backups.exists())

    def test_a_database_from_a_newer_release_is_refused_with_the_way_out(self):
        self.start()
        self.execute("UPDATE alembic_version SET version_num = 'ffffffffffff'")

        with self.assertRaisesRegex(DatabaseTooNewError, "ffffffffffff.*newer release"):
            self.start()

        self.assertFalse(self.backups.exists())


if __name__ == "__main__":
    unittest.main()
