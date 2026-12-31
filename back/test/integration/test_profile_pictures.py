import logging
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from collections.abc import Callable
from contextlib import closing
from dataclasses import replace
from datetime import datetime, timedelta
from functools import partial
from pathlib import Path
from typing import Any
from unittest.mock import patch

from flask import Flask
from sqlalchemy import Engine, event, text

from back.src.driver.database import db, leave_no_trace
from back.src.entity.level import Level
from back.src.entity.profile_picture_history import ProfilePictureHistory
from back.src.entity.user import User
from back.src.interactor.clean_picture import CleanPicture, clean_picture
from back.src.interactor.profile_pictures import GeminiImageGenerator, PictureError, PictureFile, ProfilePictures
from back.src.repository.level_repository import LevelRepository
from back.src.repository.profile_picture_history_repository import ProfilePictureHistoryRepository
from back.test.pictures import PICTURE, chunk, data_url, exif, png, turned
from back.test.support import AppTest

IMAGE = PICTURE.removeprefix("data:image/png;base64,")


class FakeImageGenerator:
    def __init__(self, image: str | None = IMAGE):
        self.image = image
        self.calls: list[list] = []

    @property
    def available(self) -> bool:
        return True

    def generate(self, contents: list) -> str | None:
        self.calls.append(contents)
        return self.image


class TransactionProbe(FakeImageGenerator):
    """Records whether the session was in a transaction when the image was drawn."""

    def __init__(self):
        super().__init__()
        self.in_transaction: list[bool] = []

    def generate(self, contents: list) -> str | None:
        self.in_transaction.append(db.session().in_transaction())
        return super().generate(contents)


class RaisingImageGenerator(FakeImageGenerator):
    def generate(self, contents: list) -> str | None:
        raise RuntimeError("quota exceeded for key sk-secret")


def add_picture(
    user: User,
    picture: str | None,
    minutes_ago: int,
    candidate: bool = False,
    level_id: int | None = None,
    clean: bool = True,
) -> ProfilePictureHistory:
    entry = ProfilePictureHistory(
        user_id=user.id,
        profile_picture=picture,
        level_id=level_id,
        is_candidate=candidate,
        is_clean=clean,
        created_at=datetime.now() - timedelta(minutes=minutes_ago),
    )
    db.session.add(entry)
    db.session.commit()
    return entry


class ProfilePicturesTest(AppTest):
    def setUp(self):
        super().setUp()
        self.fake = FakeImageGenerator()
        self.pictures = ProfilePictures(self.fake)
        self.levels = LevelRepository().all_ordered()
        self.ana = self.make_user("ana", experience_points=self.levels[2].required_experience)
        self.ben = self.make_user("ben")

    def history(self, user: User) -> list[ProfilePictureHistory]:
        return ProfilePictureHistoryRepository().by_user_id(user.id)

    def test_generating_for_a_level_starts_from_the_candidate(self):
        add_picture(self.ana, "data:image/png;base64,first", 10)
        add_picture(self.ana, "data:image/png;base64,chosen", 5, candidate=True)
        level = self.levels[2]

        picture = self.pictures.generate_for_level(self.ana, level.id)

        [contents] = self.fake.calls
        self.assertIn(level.label_de, contents[0])
        self.assertEqual(contents[1], {"inline_data": {"mime_type": "image/png", "data": "chosen"}})
        self.assertEqual(self.history(self.ana)[0], picture)
        self.assertEqual(
            (picture.user_id, picture.profile_picture, picture.level_id, picture.is_candidate),
            (self.ana.id, f"data:image/png;base64,{IMAGE}", level.id, False),
        )

    def test_without_a_chosen_candidate_generation_starts_from_the_first_picture(self):
        add_picture(self.ana, "data:image/png;base64,first", 10)
        add_picture(self.ana, "data:image/png;base64,second", 5)

        self.pictures.generate_for_level(self.ana)

        self.assertEqual(self.fake.calls[0][1]["inline_data"]["data"], "first")

    def test_without_a_level_the_picture_is_for_the_users_level(self):
        picture = self.pictures.generate_for_level(self.ana)

        self.assertEqual(picture.level_id, self.ana.level_id)
        # Without earlier pictures the prompt goes alone, and the first picture becomes the candidate.
        self.assertEqual(len(self.fake.calls[0]), 1)
        self.assertTrue(picture.is_candidate)

    def test_only_a_level_the_user_reached_is_drawn(self):
        for level in (self.levels[0], self.levels[2]):
            self.assertEqual(self.pictures.generate_for_level(self.ana, level.id).level_id, level.id)

        with self.assertRaises(PictureError) as raised:
            self.pictures.generate_for_level(self.ana, self.levels[3].id)

        self.assertEqual(raised.exception.kind, PictureError.Kind.NOT_REACHED)
        self.assertEqual(len(self.fake.calls), 2)
        self.assertEqual(len(self.history(self.ana)), 2)

    def test_the_prompt_names_the_levels_rank_among_all_levels(self):
        self.pictures.generate_for_level(self.ana, self.levels[2].id)

        self.assertIn(f"rank 3 of {len(self.levels)} ", self.fake.calls[0][0])

    def test_the_rank_follows_required_experience_not_ids(self):
        squeezed_in = Level(
            name="level.squeezedIn",
            label_en="Squeezed In",
            label_de="Dazwischen",
            required_experience=self.levels[0].required_experience + 1,
        )
        db.session.add(squeezed_in)
        db.session.commit()

        # Reached by experience, though its id is above the user's level's.
        self.pictures.generate_for_level(self.ana, squeezed_in.id)
        self.pictures.generate_for_level(self.ana, self.levels[2].id)

        total = len(self.levels) + 1
        self.assertGreater(squeezed_in.id, self.levels[-1].id)
        self.assertIn(f"rank 2 of {total} ", self.fake.calls[0][0])
        self.assertIn(f"rank 4 of {total} ", self.fake.calls[1][0])

    def test_generating_from_a_prompt_saves_the_users_picture(self):
        picture = self.pictures.generate_from_prompt(self.ana, "a banana")

        self.assertEqual(self.fake.calls, [["a banana"]])
        self.assertEqual(self.history(self.ana), [picture])
        self.assertEqual(
            (picture.profile_picture, picture.level_id), (f"data:image/png;base64,{IMAGE}", self.ana.level_id)
        )

    def test_the_generator_draws_outside_a_transaction(self):
        probe = TransactionProbe()
        pictures = ProfilePictures(probe)
        add_picture(self.ana, "data:image/png;base64,chosen", 5, candidate=True)

        for generate in (
            lambda: pictures.generate_for_level(self.ana),
            lambda: pictures.generate_from_prompt(self.ana, "x"),
        ):
            db.session.execute(text("SELECT 1"))
            self.assertTrue(db.session().in_transaction())
            generate()

        # A transaction holds the database's write lock (ADR 0007); the image model takes seconds.
        self.assertEqual(probe.in_transaction, [False, False])

    def test_a_failed_generation_says_why_and_saves_nothing(self):
        for generator, level_id, kind in (
            (FakeImageGenerator(image=None), None, PictureError.Kind.NO_IMAGE),
            (self.fake, 999, PictureError.Kind.UNKNOWN_LEVEL),
        ):
            with self.subTest(kind=kind), self.assertRaises(PictureError) as raised:
                ProfilePictures(generator).generate_for_level(self.ana, level_id)
            self.assertEqual(raised.exception.kind, kind)
        with self.assertRaises(PictureError) as raised:
            ProfilePictures(FakeImageGenerator(image=None)).generate_from_prompt(self.ana, "x")
        self.assertEqual(raised.exception.kind, PictureError.Kind.NO_IMAGE)
        # An unknown level fails the prompt before the model is asked.
        self.assertEqual(self.fake.calls, [])
        self.assertEqual(self.history(self.ana), [])

    def test_a_generator_error_is_logged_and_reported_as_failed(self):
        with (
            self.assertLogs("back.src.interactor.profile_pictures", "ERROR") as logs,
            self.assertRaises(PictureError) as raised,
        ):
            ProfilePictures(RaisingImageGenerator()).generate_from_prompt(self.ana, "x")

        self.assertEqual(raised.exception.kind, PictureError.Kind.FAILED)
        self.assertIn("sk-secret", "\n".join(logs.output))
        self.assertEqual(self.history(self.ana), [])

    def test_without_an_api_key_nothing_is_generated(self):
        with self.assertLogs("back.src.interactor.profile_pictures"):
            pictures = ProfilePictures(GeminiImageGenerator(api_key=None))

        self.assertEqual((pictures.available, self.pictures.available), (False, True))
        for generate in (
            lambda: pictures.generate_for_level(self.ana),
            lambda: pictures.generate_from_prompt(self.ana, "x"),
        ):
            with self.assertRaises(PictureError) as raised:
                generate()
            self.assertEqual(raised.exception.kind, PictureError.Kind.UNAVAILABLE)
        self.assertEqual(self.history(self.ana), [])

    def test_a_reference_is_sent_as_the_type_it_has(self):
        add_picture(self.ana, "data:image/webp;base64,photo", 5)

        self.pictures.generate_for_level(self.ana)

        self.assertEqual(self.fake.calls[0][1], {"inline_data": {"mime_type": "image/webp", "data": "photo"}})

    def test_a_picture_is_found_by_its_key_alone(self):
        picture = add_picture(self.ana, "data:image/webp;base64,aGk=", 5)
        old_path = add_picture(self.ana, "/static/ana.png", 9)
        script = add_picture(self.ana, "data:image/svg+xml;base64,aGk=", 9)
        assert picture.key and old_path.key and script.key

        self.assertEqual(self.pictures.file(picture.key), PictureFile(b"hi", "image/webp"))
        for key in (str(picture.id), old_path.key, script.key):
            with self.subTest(key=key):
                self.assertIsNone(self.pictures.file(key))

    def test_only_a_picture_has_a_key_and_no_two_share_one(self):
        keys = [add_picture(user, "data:image/png;base64,aGk=", 5).key for user in (self.ana, self.ana, self.ben)]

        self.assertEqual(len(set(keys)), 3)
        self.assertTrue(all(key is not None and len(key) >= 20 for key in keys), keys)
        self.assertIsNone(add_picture(self.ana, None, 1).key)

    def test_choosing_the_candidate(self):
        first = add_picture(self.ana, "/static/a.png", 10, candidate=True)
        second = add_picture(self.ana, "/static/b.png", 5)

        self.pictures.choose_candidate(self.ana, second.id)

        self.assertEqual(
            [(e.id, e.is_candidate) for e in self.history(self.ana)], [(second.id, True), (first.id, False)]
        )

    def test_only_the_owner_chooses_a_picture_that_exists(self):
        picture = add_picture(self.ana, "/static/a.png", 10)

        for user, picture_id, kind in (
            (self.ben, picture.id, PictureError.Kind.NOT_YOURS),
            (self.ana, 999, PictureError.Kind.NOT_FOUND),
        ):
            with self.subTest(kind=kind), self.assertRaises(PictureError) as raised:
                self.pictures.choose_candidate(user, picture_id)
            self.assertEqual(raised.exception.kind, kind)
        self.assertFalse(picture.is_candidate)

    def test_an_added_picture_is_cleaned_and_gets_the_type_it_really_has(self):
        given = data_url(png(CAMERA), "image/webp")

        added = self.pictures.add(self.ana, self.pictures.clean(given))

        self.assertEqual((added.profile_picture, added.is_clean), (data_url(png(TURNED)), True))

    def test_a_picture_that_cannot_be_read_is_refused(self):
        for picture in (data_url(b"GPS"), data_url(png()[:-25]), "/pics/ana.png"):
            with self.subTest(picture=picture), self.assertRaises(PictureError) as raised:
                self.pictures.clean(picture)
            self.assertEqual(raised.exception.kind, PictureError.Kind.UNREADABLE)

    def test_a_removed_picture_is_nothing_to_clean(self):
        removed = self.pictures.add(self.ana, None)

        self.assertEqual((removed.profile_picture, removed.key, removed.is_clean), (None, None, False))
        self.assertEqual(ProfilePictureHistoryRepository().to_clean(), [])

    def test_a_generated_picture_is_cleaned_too(self):
        self.fake.image = data_url(png(CAMERA)).partition(",")[2]

        self.assertEqual(self.pictures.generate_for_level(self.ana).profile_picture, data_url(png(TURNED)))

        self.fake.image = data_url(b"GPS").partition(",")[2]
        with self.assertRaises(PictureError) as raised:
            self.pictures.generate_from_prompt(self.ana, "x")
        self.assertEqual(raised.exception.kind, PictureError.Kind.NO_IMAGE)
        self.assertEqual(len(self.history(self.ana)), 1)

    def test_the_image_model_never_gets_a_picture_nobody_cleaned(self):
        add_picture(self.ana, data_url(png(CAMERA)), 5, candidate=True, clean=False)

        with self.assertRaises(PictureError) as raised:
            self.pictures.generate_for_level(self.ana)

        self.assertEqual((raised.exception.kind, self.fake.calls), (PictureError.Kind.UNREADABLE, []))
        with self.assertLogs(LOGGER):
            self.pictures.clean_stored()
        self.pictures.generate_for_level(self.ana)
        self.assertEqual(self.fake.calls[0][1]["inline_data"]["data"], data_url(png(TURNED)).partition(",")[2])


LOGGER = "back.src.interactor.profile_pictures"
CAMERA, TURNED = chunk(b"eXIf", exif(6)), chunk(b"eXIf", turned(6))


class CleanStoredTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")

    def stored(self, picture: str | None, **more) -> int:
        return add_picture(self.ana, picture, 5, clean=False, **more).id

    def clean(self, pictures: ProfilePictures | None = None) -> list[str]:
        with self.assertLogs(LOGGER, "WARNING") as logs:
            (pictures or ProfilePictures()).clean_stored()
        db.session.expire_all()
        return [record.getMessage() for record in logs.records]

    @staticmethod
    def entry(picture_id: int) -> ProfilePictureHistory:
        entry = db.session.get(ProfilePictureHistory, picture_id)
        assert entry is not None
        return entry

    def test_a_cleaned_picture_gets_a_new_address_and_keeps_all_else(self):
        level = LevelRepository().all_ordered()[1].id
        picture_id = self.stored(data_url(png(CAMERA)), candidate=True, level_id=level)
        before = self.entry(picture_id)
        key, created_at = before.key, before.created_at

        self.assertEqual(self.clean(), ["Cleaned 1 stored profile pictures of their metadata"])

        after = self.entry(picture_id)
        self.assertEqual((after.profile_picture, after.is_clean), (data_url(png(TURNED)), True))
        self.assertEqual((after.created_at, after.is_candidate, after.level_id), (created_at, True, level))
        self.assertNotEqual(after.key, key)
        self.assertEqual(db.session.get_one(User, self.ana.id).picture_key, after.key)

    def test_one_with_nothing_to_clean_keeps_its_address(self):
        picture_id = self.stored(PICTURE)
        key = self.entry(picture_id).key

        self.clean()

        after = self.entry(picture_id)
        self.assertEqual((after.profile_picture, after.key, after.is_clean), (PICTURE, key, True))

    def test_one_that_cannot_be_cleaned_stays_and_is_named_at_each_start(self):
        pictures = [data_url(b"GIF89aGPS", "image/gif"), "data:image/png;base64,abcde", "data:image/svg+xml,<svg/>"]
        ids = [self.stored(picture) for picture in pictures]
        keys = [self.entry(picture_id).key for picture_id in ids]

        for _ in range(2):
            *each, summary = self.clean()
            self.assertEqual(len(each), 3)
            for picture_id, line in zip(ids, each, strict=True):
                self.assertIn(f"Profile picture {picture_id} of user {self.ana.id} can't be cleaned", line)
            self.assertEqual(
                summary, "3 profile pictures can't be cleaned and stay as they were uploaded, listed above"
            )

        self.assertEqual([self.entry(i).profile_picture for i in ids], pictures)
        self.assertEqual([self.entry(i).key for i in ids], keys)

    def test_paths_and_removed_pictures_are_none_and_a_clean_start_says_nothing(self):
        self.stored("/static/ana.png")
        self.stored(None)

        with self.assertNoLogs(LOGGER):
            ProfilePictures().clean_stored()

    def test_an_error_nobody_thought_of_leaves_that_picture_and_does_not_stop_the_start(self):
        ids = [self.stored(data_url(png(CAMERA, colour=colour))) for colour in (1, 2)]

        def clean(content: bytes) -> CleanPicture:
            if content == png(CAMERA, colour=1):
                raise ZeroDivisionError("a bug")
            return clean_picture(content)

        messages = self.clean(ProfilePictures(clean=clean))

        self.assertIn("a bug", messages[0])
        self.assertEqual([self.entry(i).is_clean for i in ids], [False, True])
        self.assertEqual(self.entry(ids[0]).profile_picture, data_url(png(CAMERA, colour=1)))

    def test_a_run_that_is_stopped_goes_on_where_it_was(self):
        ids = [self.stored(data_url(png(CAMERA, colour=colour))) for colour in (1, 2, 3)]
        done: list[bytes] = []

        def clean(content: bytes) -> CleanPicture:
            if len(done) == 1:
                raise KeyboardInterrupt
            done.append(content)
            return clean_picture(content)

        with self.assertRaises(KeyboardInterrupt):
            ProfilePictures(clean=clean).clean_stored()
        db.session.rollback()
        self.assertEqual([self.entry(i).is_clean for i in ids], [True, False, False])
        first_key = self.entry(ids[0]).key

        self.assertEqual(self.clean(), ["Cleaned 2 stored profile pictures of their metadata"])
        self.assertEqual(self.entry(ids[0]).key, first_key)
        self.assertEqual(
            [self.entry(i).profile_picture for i in ids], [data_url(png(TURNED, colour=c)) for c in (1, 2, 3)]
        )


STORE_AND_DIE = """
import os, sqlite3, sys
connection = sqlite3.connect(sys.argv[1])
connection.execute("PRAGMA journal_mode = WAL")
for picture in sys.stdin.read().split():
    connection.execute(
        "INSERT INTO profile_picture_history (user_id, profile_picture, key, created_at, is_candidate)"
        " VALUES (1, ?, hex(randomblob(9)), '2026-01-01 20:15:00.000000', 0)",
        [picture],
    )
connection.commit()
os.kill(os.getpid(), 9)
"""


class CleanStoredOnFileTest(unittest.TestCase):
    """What only a database file has: a WAL, free pages, bytes that aren't text, and an end."""

    SECRET = b"SECRET" * 3000

    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "raclotto.db"
        self.app = Flask("clean-stored-test")
        self.app.config["SQLALCHEMY_DATABASE_URI"] = f"sqlite:///{self.path}"
        db.init_app(self.app)
        with self.app.app_context():
            self.addCleanup(self.dispose)
            db.create_all()
            db.session.add(User(id=1, name="ana", password="x"))
            db.session.commit()

    def dispose(self) -> None:
        with self.app.app_context():
            db.session.remove()
            db.engine.dispose()

    def store(self, *pictures: str) -> None:
        with self.app.app_context():
            db.session.add_all(ProfilePictureHistory(user_id=1, profile_picture=picture) for picture in pictures)
            db.session.commit()
            db.session.remove()

    def photo(self, colour: int = 200) -> str:
        return data_url(png(CAMERA, chunk(b"tEXt", b"x\0" + self.SECRET), colour=colour))

    def clean(self, clean: Callable[[bytes], CleanPicture] = clean_picture) -> list[str]:
        """The start's part, in the warnings it logs."""
        with self.app.app_context(), self.assertLogs("back.src", "WARNING") as logs:
            # The logger has to say something for assertLogs.
            logging.getLogger("back.src").warning("started")
            ProfilePictures(clean=clean).clean_stored()
            db.session.remove()
        return [record.getMessage() for record in logs.records[1:]]

    def execute(self, sql: str, *values: object) -> list[tuple]:
        with closing(sqlite3.connect(self.path)) as connection, connection:
            return connection.execute(sql, values).fetchall()

    def files_with_the_secret(self) -> list[str]:
        needle = self.photo()[-3000:-2000].encode()
        return [file.name for file in self.path.parent.iterdir() if needle in file.read_bytes()]

    def leave_a_trace(self) -> None:
        """A picture in the file's free pages; whether an overwritten one leaves any is up to the SQLite build."""
        with closing(sqlite3.connect(self.path)) as connection:
            connection.execute("PRAGMA secure_delete = OFF")
            with connection:
                connection.execute("CREATE TABLE trace AS SELECT ? AS picture", [self.photo()])
            with connection:
                connection.execute("DROP TABLE trace")

    def killed_while_storing(self, *pictures: str) -> None:
        """A process that ends without closing the database, as the server does on SIGTERM."""
        self.dispose()
        subprocess.run(
            [sys.executable, "-c", STORE_AND_DIE, str(self.path)], input="\n".join(pictures).encode(), check=False
        )

    def test_nothing_of_the_old_pictures_stays_in_the_database_or_its_wal(self):
        # On where SQLite was built so; most aren't.
        off = event.listens_for(db_engine(self.app), "connect")(
            lambda connection, _: connection.execute("PRAGMA secure_delete = OFF")
        )
        self.addCleanup(event.remove, db_engine(self.app), "connect", off)
        self.killed_while_storing(*(self.photo(colour) for colour in range(4)))
        self.assertEqual(self.files_with_the_secret(), ["raclotto.db-wal"])

        self.assertEqual(self.clean(), ["Cleaned 4 stored profile pictures of their metadata"])

        self.assertEqual(self.files_with_the_secret(), [])
        self.assertEqual(self.path.with_name("raclotto.db-wal").stat().st_size, 0)

    def test_a_start_that_dies_before_the_rebuild_leaves_it_to_the_next(self):
        self.store(*(self.photo(colour) for colour in range(4)))
        with patch("back.src.interactor.profile_pictures.wipe_traces", return_value=False):
            self.clean()
        self.dispose()
        self.leave_a_trace()
        self.assertEqual(self.files_with_the_secret(), ["raclotto.db"])

        self.assertEqual(self.clean(), [])

        self.assertEqual(self.files_with_the_secret(), [])
        self.assertEqual(self.execute("PRAGMA user_version"), [(0,)])

    def test_a_rebuild_without_room_still_empties_the_wal_and_is_tried_again(self):
        class NoRoom(sqlite3.Connection):
            def execute(self, sql: str, *parameters: Any) -> sqlite3.Cursor:
                if sql == "VACUUM":
                    raise sqlite3.OperationalError("database or disk is full")
                return super().execute(sql, *parameters)

        self.store(self.photo())
        with patch("back.src.driver.database.sqlite3.connect", partial(sqlite3.connect, factory=NoRoom)):
            _, reason, consequence = self.clean()
        self.assertEqual(reason, "Can't rebuild the database: database or disk is full")
        self.assertIn("The database files may still hold pictures", consequence)
        self.assertEqual(self.path.with_name("raclotto.db-wal").stat().st_size, 0)
        self.assertEqual(self.execute("PRAGMA user_version"), [(1,)])

        self.assertEqual(self.clean(), [])

        self.assertEqual(self.execute("PRAGMA user_version"), [(0,)])

    def test_what_is_replaced_is_overwritten_even_if_the_rebuild_never_succeeds(self):
        with self.app.app_context():
            db.session.execute(text("PRAGMA secure_delete = OFF"))
            leave_no_trace()
            self.assertEqual(db.session.execute(text("PRAGMA secure_delete")).scalar(), 1)
            db.session.rollback()

    def test_a_start_that_cleans_nothing_rebuilds_nothing(self):
        self.store(data_url(b"GIF89a", "image/gif"))
        statements: list[str] = []

        class Listening(sqlite3.Connection):
            def execute(self, sql: str, *parameters: Any) -> sqlite3.Cursor:
                statements.append(sql)
                return super().execute(sql, *parameters)

        with patch("back.src.driver.database.sqlite3.connect", partial(sqlite3.connect, factory=Listening)):
            self.clean()

        self.assertIn("PRAGMA wal_checkpoint(TRUNCATE)", statements)
        self.assertNotIn("VACUUM", statements)

    def test_a_wal_that_cannot_be_emptied_is_said_and_tried_again_with_nothing_left_to_clean(self):
        self.killed_while_storing(self.photo())
        with closing(sqlite3.connect(self.path)) as reader, patch("back.src.driver.database._WIPE_SECONDS", 0):
            reader.execute("BEGIN")
            reader.execute("SELECT COUNT(*) FROM user").fetchone()
            messages = self.clean()
        self.assertEqual(len(messages), 2)
        self.assertIn("The database files may still hold pictures", messages[1])
        self.assertEqual(self.files_with_the_secret(), ["raclotto.db-wal"])

        self.assertEqual(self.clean(), [])

        self.assertEqual(self.files_with_the_secret(), [])

    def test_a_row_that_cannot_be_read_is_named_and_the_next_one_cleaned(self):
        self.store(self.photo(1), self.photo(2), self.photo(3))
        self.execute(
            "UPDATE profile_picture_history SET profile_picture = CAST(x'646174613AFF' || profile_picture AS TEXT)"
            " WHERE id = 1"
        )
        self.execute("UPDATE profile_picture_history SET created_at = 'yesterday' WHERE id = 2")

        broken = self.execute("SELECT hex(profile_picture) FROM profile_picture_history WHERE id = 1")[0][0]

        named, cleaned, kept = self.clean()

        self.assertLess(len(named), 200)

        self.assertIn("Profile picture 1 of user 1 can't be cleaned: Could not decode to UTF-8", named)
        self.assertEqual(cleaned, "Cleaned 2 stored profile pictures of their metadata")
        self.assertIn("1 profile pictures can't be cleaned", kept)
        rows = self.execute("SELECT is_clean, hex(profile_picture), created_at FROM profile_picture_history")
        self.assertEqual([row[0] for row in rows], [0, 1, 1])
        self.assertEqual((rows[0][1], rows[1][2]), (broken, "yesterday"))

    def test_a_full_disk_ends_the_pass_with_every_picture_whole_and_the_next_start_goes_on(self):
        # Cleaned they are as large, so writing one needs room.
        pictures = [data_url(png(CAMERA, after_data=chunk(b"IDAT", bytes((n,)) * 400_000))) for n in range(3)]
        self.store(*pictures)
        before = self.execute("SELECT profile_picture, key, is_clean FROM profile_picture_history")
        done: list[bytes] = []

        def fills_the_disk(content: bytes) -> CleanPicture:
            if done:
                # It can't go below what is in use, so nothing more fits.
                db.session.execute(text("PRAGMA max_page_count = 1"))
            done.append(content)
            clean = clean_picture(content)
            return clean if len(done) == 1 else replace(clean, content=clean.content + bytes(2_000_000))

        [cleaned_error] = self.clean(fills_the_disk)

        self.assertEqual(
            cleaned_error, "Stopped cleaning profile pictures; the next start goes on: database or disk is full"
        )
        after = self.execute("SELECT profile_picture, key, is_clean FROM profile_picture_history")
        self.assertEqual([row[2] for row in after], [1, 0, 0])
        self.assertEqual(after[1:], before[1:])
        self.dispose()

        self.assertEqual(self.clean(), ["Cleaned 2 stored profile pictures of their metadata"])

    def test_a_database_nobody_can_write_to_ends_the_pass_at_once(self):
        self.store(*(self.photo(colour) for colour in range(3)))
        busy = event.listens_for(db_engine(self.app), "connect")(
            lambda connection, _: connection.execute("PRAGMA busy_timeout = 0")
        )
        self.addCleanup(event.remove, db_engine(self.app), "connect", busy)
        self.dispose()
        with closing(sqlite3.connect(self.path)) as writer, patch("back.src.driver.database._WIPE_SECONDS", 0):
            writer.execute("BEGIN IMMEDIATE")
            messages = self.clean()

        self.assertEqual(messages[0], "Stopped cleaning profile pictures; the next start goes on: database is locked")
        self.assertEqual(self.execute("SELECT SUM(is_clean) FROM profile_picture_history"), [(0,)])


def db_engine(app: Flask) -> Engine:
    with app.app_context():
        return db.engine
