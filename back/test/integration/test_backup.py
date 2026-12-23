import contextlib
import io
import os
import sqlite3
import tempfile
import unittest
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path

from back.src import backup, main
from back.src.backup import BackupError, MigrationCopy, back_up, database_path
from back.src.driver.database import db
from back.test.integration.test_server import ServerTest


def _make_database(path: Path) -> None:
    with closing(sqlite3.connect(path)) as connection:
        connection.execute("CREATE TABLE pan (id INTEGER PRIMARY KEY, name TEXT)")
        connection.execute("INSERT INTO pan (name) VALUES ('Käse Knauserer')")
        connection.commit()


def _pans(path: Path) -> list:
    with closing(sqlite3.connect(path)) as connection:
        return connection.execute("SELECT id, name FROM pan").fetchall()


class BackUpTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.dir = Path(directory.name)
        self.database = self.dir / "raclotto.db"
        _make_database(self.database)
        self.environ = {"RACLOTTO_DATABASE_URL": f"sqlite:///{self.database}"}

    def test_copies_the_database_to_the_destination(self):
        destination = self.dir / "backups" / "copy.db"

        self.assertEqual(backup.main([str(destination)], self.environ, stdout=io.BytesIO()), 0)

        self.assertEqual(_pans(destination), [(1, "Käse Knauserer")])

    def test_dash_writes_the_copy_to_stdout(self):
        destination = self.dir / "streamed.db"

        with destination.open("wb") as stdout:
            self.assertEqual(backup.main(["-"], self.environ, stdout=stdout), 0)

        self.assertEqual(_pans(destination), [(1, "Käse Knauserer")])

    def test_the_copy_includes_what_is_still_in_the_wal_of_a_running_server(self):
        with closing(sqlite3.connect(self.database, isolation_level=None)) as server:
            server.execute("PRAGMA journal_mode = WAL")
            server.execute("PRAGMA wal_autocheckpoint = 0")
            server.execute("INSERT INTO pan (name) VALUES ('Fondue Fiasko')")
            server.execute("BEGIN IMMEDIATE")
            server.execute("INSERT INTO pan (name) VALUES ('uncommitted')")
            destination = self.dir / "copy.db"

            back_up(self.database, destination)

            server.execute("ROLLBACK")
        self.assertEqual(_pans(destination), [(1, "Käse Knauserer"), (2, "Fondue Fiasko")])

    def test_never_overwrites_an_existing_file(self):
        destination = self.dir / "copy.db"
        destination.write_bytes(b"keep me")

        with self.assertRaises(BackupError):
            back_up(self.database, destination)

        self.assertEqual(destination.read_bytes(), b"keep me")

    def test_the_copy_is_private(self):
        destination = self.dir / "copy.db"

        back_up(self.database, destination)

        self.assertEqual(destination.stat().st_mode & 0o777, 0o600)

    def test_a_destination_that_cannot_be_written_is_reported(self):
        folder = self.dir / "file"
        folder.write_text("not a folder")

        with contextlib.redirect_stderr(io.StringIO()) as stderr:
            code = backup.main([str(folder / "copy.db")], self.environ, stdout=io.BytesIO())

        self.assertEqual(code, 1)
        self.assertIn("Backup failed", stderr.getvalue())

    def test_a_missing_database_is_an_error_not_an_empty_copy(self):
        destination = self.dir / "copy.db"

        with self.assertRaises(BackupError):
            back_up(self.dir / "missing.db", destination)

        self.assertFalse((self.dir / "missing.db").exists())
        self.assertFalse(destination.exists())

    def test_only_sqlite_files_can_be_backed_up(self):
        for url in ("sqlite://", "postgresql://raclotto@localhost/raclotto"):
            with self.subTest(url=url), self.assertRaises(BackupError):
                database_path({"RACLOTTO_DATABASE_URL": url})


class MigrationCopyTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.database = Path(directory.name) / "raclotto.db"
        self.backups = Path(directory.name) / "backups"
        _make_database(self.database)

    def kept_copy(self, day: int = 1) -> Path:
        copy = MigrationCopy(self.database, "0123456789ab", datetime(2026, 12, day, tzinfo=UTC))
        copy.take()
        copy.keep()
        copy.prune()
        return copy.path

    def files(self) -> list[str]:
        return sorted(file.name for file in self.backups.iterdir())

    def test_a_copy_has_its_final_name_only_once_kept(self):
        copy = MigrationCopy(self.database, None)

        copy.take()
        self.assertEqual(self.files(), [f"{copy.path.name}.partial"])
        copy.keep()

        self.assertEqual(self.files(), [copy.path.name])
        self.assertRegex(copy.path.name, r"^raclotto\.\d{8}T\d{6}Z\.unversioned\.db$")
        self.assertEqual(_pans(copy.path), [(1, "Käse Knauserer")])

    def test_copies_of_killed_migrations_are_cleared_away_and_push_out_no_kept_one(self):
        kept = [self.kept_copy(day).name for day in (1, 2, 3)]
        (self.backups / f"{kept[0]}.partial-journal").touch()

        for _ in range(4):
            MigrationCopy(self.database, "0123456789ab").take()

        self.assertEqual([name for name in self.files() if name.endswith(".db")], kept)
        self.assertEqual(len(self.files()), 4)

    def test_pruning_keeps_the_newest_three_and_every_file_the_app_did_not_make(self):
        self.backups.mkdir()
        stamp = "20200101T000000Z"
        foreign = [
            "raclotto-2020-01-01.db",
            f"raclotto.{stamp}.keep.db",
            f"raclotto.{stamp}.0123456789ab.db.bak",
            f"other.{stamp}.0123456789ab.db",
            f"other.{stamp}.0123456789ab.db.partial",
        ]
        for name in foreign:
            (self.backups / name).write_text("keep me")
        (self.backups / f"raclotto.{stamp}.ba9876543210.db").mkdir()

        copies = [self.kept_copy(day).name for day in range(1, 6)]

        self.assertEqual(self.files(), sorted([*foreign, f"raclotto.{stamp}.ba9876543210.db", *copies[-3:]]))

    def test_a_copy_never_replaces_one_from_the_same_second(self):
        copies = [self.kept_copy().name for _ in range(2)]

        self.assertEqual(self.files(), copies)
        self.assertEqual(len(set(copies)), 2)

    def test_a_clock_set_back_does_not_cost_the_newest_copy(self):
        self.backups.mkdir()
        for day in range(1, 5):
            (self.backups / f"raclotto.2999010{day}T000000Z.0123456789ab.db").touch()

        copy = self.kept_copy()

        self.assertEqual(
            self.files(),
            [
                copy.name,
                "raclotto.29990103T000000Z.0123456789ab.db",
                "raclotto.29990104T000000Z.0123456789ab.db",
            ],
        )


class DatabasePathTest(ServerTest):
    def test_finds_the_file_the_server_opens_by_default(self):
        working_directory = Path(os.getcwd())
        self.addCleanup(os.chdir, working_directory)
        os.chdir(self.database.parent)
        environ = {"RACLOTTO_DATABASE_URL": ""}

        app = self.build(main.create_app, **environ)

        with app.app_context():
            served = Path(db.engine.url.database or "")
        self.assertEqual(database_path(environ).resolve(), served.resolve())
        self.assertEqual(served.resolve(), (self.database.parent / "instance" / "raclotto.db").resolve())


if __name__ == "__main__":
    unittest.main()
