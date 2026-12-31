"""Copies of the SQLite database: `python -m back.src.backup DEST` while the server runs (`-` for
stdout), and the one `migrate()` takes before it changes a database (ADR 0011).

The command reads the database URL like the servers do (environment, then `.env`). Copies are taken
through SQLite's backup API, so they are consistent even mid-write and include what is still in the
WAL file, unlike copying `raclotto.db`.
"""

import errno
import logging
import os
import re
import shutil
import sqlite3
import sys
import tempfile
from collections.abc import Mapping, Sequence
from contextlib import closing, suppress
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import BinaryIO

from dotenv import load_dotenv
from sqlalchemy.engine import make_url

from back.src.driver.config import database_url

# The servers' instance folder: Flask puts it under the working directory.
INSTANCE_FOLDER = Path("instance")

logger = logging.getLogger(__name__)


class BackupError(RuntimeError):
    """The backup can't be taken; nothing was written."""


def database_path(environ: Mapping[str, str]) -> Path:
    url = make_url(database_url(environ))
    if url.get_backend_name() != "sqlite" or url.database in (None, "", ":memory:"):
        raise BackupError(f"Only a SQLite database file can be backed up, not {url.render_as_string()}")
    assert url.database is not None
    path = Path(url.database)
    return path if path.is_absolute() else INSTANCE_FOLDER / path


def back_up(source: Path, destination: Path) -> None:
    _refuse_missing(source)
    destination.parent.mkdir(parents=True, exist_ok=True)
    try:
        # Private: it holds password hashes.
        os.close(os.open(destination, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600))
    except FileExistsError as error:
        raise BackupError(f"{destination} already exists") from error
    try:
        with closing(sqlite3.connect(destination)) as copy:
            _fill(copy, source)
    except BaseException:
        destination.unlink(missing_ok=True)
        raise


def stream(source: Path, stdout: BinaryIO) -> None:
    """Write a copy to ``stdout``, by way of a file on the database's disk: `/tmp` may be memory. Somebody who may
    only read the database's folder gets the file in the temporary one.

    The file loses its name before anything is in it, so nobody else can open it or take it for a backup, and the
    system frees it however this process ends.
    """
    _refuse_missing(source)
    handle, name = _unfinished(source)
    with open(handle, "rb") as file:
        try:
            copy = sqlite3.connect(name)
        finally:
            os.unlink(name)
        with closing(copy):
            # A journal would need the name; a copy that fails is thrown away.
            copy.execute("PRAGMA journal_mode = OFF")
            _fill(copy, source)
        shutil.copyfileobj(file, stdout)
    stdout.flush()


def _unfinished(source: Path) -> tuple[int, str]:
    """A new, empty file, open, and its path; mkstemp makes it private."""
    prefix, suffix = f"{source.name}.", ".unfinished"
    try:
        return tempfile.mkstemp(suffix, prefix, dir=source.parent)
    except OSError as error:
        if error.errno not in (errno.EACCES, errno.EPERM, errno.EROFS):
            raise
        return tempfile.mkstemp(suffix, prefix)


def _refuse_missing(source: Path) -> None:
    if not source.is_file():
        raise BackupError(f"There is no database at {source}")


def _fill(copy: sqlite3.Connection, source: Path) -> None:
    # Read-only, so a mistyped URL can't create an empty database instead.
    with closing(sqlite3.connect(f"{source.resolve().as_uri()}?mode=ro", uri=True)) as live:
        live.backup(copy)


class MigrationCopy:
    """A copy of a database from before its migration, in `backups/` beside it.

    It is a `.partial` file until `keep`, which comes just before the commit: a process killed while
    migrating leaves one that the next copy clears away, so a crash loop neither fills the folder nor
    pushes out good copies. Only a kill between `keep` and the commit leaves a finished copy too many.
    """

    KEPT = 3

    def __init__(self, source: Path, revision: str | None, taken_at: datetime | None = None) -> None:
        self._source = source
        self._folder = source.parent / "backups"
        # Exactly the names given below, so no other file is ever deleted.
        self._name = re.compile(
            rf"{re.escape(source.stem)}\.[0-9]{{8}}T[0-9]{{6}}Z\.([0-9a-f]{{12}}|unversioned)\.db"
            r"(?P<partial>\.partial(-journal)?)?"
        )
        # In UTC, so names sort by age when the clocks change.
        self.path = self._free_path(taken_at or datetime.now(UTC), revision or "unversioned")
        self._partial = self.path.with_name(self.path.name + ".partial")
        self._written = self._partial

    def take(self) -> None:
        """Copy the database; raises BackupError if that fails."""
        try:
            self._folder.mkdir(mode=0o700, exist_ok=True)
            for leftover in self._files(partial=True):
                leftover.unlink()
            back_up(self._source, self._partial)
        except (BackupError, OSError, sqlite3.Error) as error:
            raise BackupError(
                f"The database has to be migrated, but can't be copied to {self._folder} first ({error}). "
                "Free disk space or fix the folder's permissions, then start again."
            ) from error

    def keep(self) -> None:
        self._written = self._partial.replace(self.path)

    def discard(self) -> None:
        # The error that led here matters more than a file left over.
        with suppress(OSError):
            self._written.unlink(missing_ok=True)

    def prune(self) -> None:
        """Delete all but this copy and the newest others."""
        try:
            others = [file for file in self._files(partial=False) if file != self.path]
            for file in others[: -(self.KEPT - 1)]:
                file.unlink()
        except OSError as error:
            logger.warning("Couldn't delete old copies of the database in %s: %s", self._folder, error)

    def _free_path(self, taken_at: datetime, revision: str) -> Path:
        while True:
            path = self._folder / f"{self._source.stem}.{taken_at:%Y%m%dT%H%M%SZ}.{revision}.db"
            if not path.exists():
                return path
            taken_at += timedelta(seconds=1)

    def _files(self, *, partial: bool) -> list[Path]:
        """This database's copies, oldest first: the finished ones, or what killed migrations left."""
        return sorted(
            file
            for file in self._folder.iterdir()
            if (match := self._name.fullmatch(file.name))
            and bool(match["partial"]) == partial
            and file.is_file()
            and not file.is_symlink()
        )


def main(argv: Sequence[str], environ: Mapping[str, str], stdout: BinaryIO) -> int:
    if len(argv) != 1:
        print("usage: python -m back.src.backup DEST   (DEST - writes to stdout)", file=sys.stderr)
        return 2
    try:
        source = database_path(environ)
        if argv[0] != "-":
            back_up(source, Path(argv[0]))
            return 0
        if stdout.isatty():
            raise BackupError("Refusing to write a database to a terminal; redirect stdout to a file")
        stream(source, stdout)
        return 0
    except (BackupError, OSError, sqlite3.Error) as error:
        print(f"Backup failed: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    load_dotenv()
    sys.exit(main(sys.argv[1:], os.environ, sys.stdout.buffer))
