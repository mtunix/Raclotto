"""A demo evening: fills a database of its own with a party of two sessions tonight and a closed one last week.

    venv/bin/python -m back.src.demo   # fills instance/demo.db anew; starts nothing
    ./dev.sh --demo                    # the same, then both dev servers on it

Everybody signs in with ``PASSWORD``, which anyone can read here, so it is only for the dev servers, and `dev.sh`
keeps both to this machine. The evening goes through the domain modules with a fixed seed, so its XP, achievements and
events are what these rolls and ratings earn, and the same each time but for keys, times and what a holiday adds: it
ended just now, or in the night the clocks change up to a few hours ago, so as not to span that.

It can't touch another database: the file's name is fixed here, `RACLOTTO_DATABASE_URL` isn't read, and a file that
is there already is replaced only if it carries the mark this module leaves.
"""

import base64
import math
import os
import random
import sqlite3
import struct
import sys
import zlib
from collections.abc import Iterator, Mapping, Sequence
from contextlib import closing, contextmanager
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from flask import Config
from sqlalchemy import event

from back.src.driver.app import App
from back.src.driver.clock import as_utc
from back.src.driver.config import development_config
from back.src.driver.database import db
from back.src.entity.ingredient import Ingredient
from back.src.entity.pan import Pan
from back.src.entity.pan_photo import PanPhoto
from back.src.entity.party import Party
from back.src.entity.profile_picture_history import ProfilePictureHistory
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.accounts import Accounts
from back.src.interactor.cheers import Cheers
from back.src.interactor.cheese_strike import CheeseStrike
from back.src.interactor.diet import CATEGORIES, SUBSTANCES
from back.src.interactor.events import Events
from back.src.interactor.ingredient_catalog import IngredientCatalog
from back.src.interactor.pan_photos import PanPhotos
from back.src.interactor.pan_ratings import PanRatings
from back.src.interactor.pan_roll import PanRoll, RollOptions
from back.src.interactor.parties import Parties
from back.src.interactor.preparation_types import PreparationTypes
from back.src.interactor.rounds import Rounds
from back.src.interactor.sessions import Sessions

DATABASE = "demo.db"
PASSWORD = "raclotto-demo"
# SQLite's field for whose file it is; "demo" in ASCII.
MARK = 0x64656D6F
# Chosen so that the evening has every surprise, and its dashboard still tells of a swap and a twin pan.
_SEED = 54

_Ingredients = tuple[tuple[str, str, str, str, dict[str, Any]], ...]
# Name, category, allergens, traits, and what else is set; an unchecked one is left to the table.
_FILLS: _Ingredients = (
    ("Kartoffeln", "vegan", "", "potato", {}),
    ("Raclettekäse", "vegetarian", "lactose histamine", "cheese", {}),
    ("Champignons", "vegan", "", "vegetable", {}),
    ("Paprika", "vegan", "", "vegetable", {"sweet": True}),
    ("Mais", "vegan", "", "vegetable", {"sweet": True}),
    ("Birne", "vegan", "fructose", "", {"sweet": True}),
    ("Speck", "meat", "histamine", "", {}),
    ("Lachs", "fish", "histamine", "", {}),
    ("Wachteleier", "vegetarian", "egg", "egg", {}),
    ("Walnüsse", "vegan", "nuts", "", {}),
    ("Jalapeños", "vegan", "", "chili vegetable", {"spicy": 3}),
    ("Cornichons", "vegan", "", "vegetable", {}),
    ("Salami", "meat", "", "", {"allergens_checked": False}),
    ("Falafel", "vegan", "", "", {"allergens_checked": False}),
)
_SAUCES: _Ingredients = (
    ("Knoblauchsoße", "vegetarian", "lactose egg", "", {}),
    ("Sweet Chili", "vegan", "", "chili", {"spicy": 1, "sweet": True}),
    ("Preiselbeeren", "vegan", "fructose", "", {"sweet": True}),
    ("Kräuterbutter", "vegetarian", "lactose", "butter", {}),
    ("Cocktailsoße", "vegetarian", "egg", "", {"allergens_checked": False}),
)
# What the other table and last week's had of it.
_ELSEWHERE = {
    "Kartoffeln",
    "Raclettekäse",
    "Champignons",
    "Paprika",
    "Speck",
    "Jalapeños",
    "Sweet Chili",
    "Kräuterbutter",
}

_EVERYTHING = {"meat": True, "fish": True}
# Minutes into the evening at which somebody rolls, and the two at which the host rolls for the whole table.
_ROLLS = range(8, 156, 8)
_ROUNDS = (40, 112)
_LENGTH = timedelta(minutes=158)
_REHEARSAL = timedelta(minutes=80)


class NotTheDemo(Exception):
    """The file in the demo's place isn't the demo's, or a running server has it open."""


class _Evening:
    """The domain modules, with the time of the evening for their clock and one source of chance."""

    def __init__(self, begin: datetime):
        self.now = begin
        self.rng = random.Random(_SEED)
        events = Events(clock=self._clock, rng=self.rng)
        self.rolls = PanRoll(self.rng, events=events, cheese_strike=CheeseStrike(self._clock))
        self.rounds = Rounds(self.rng, pan_roll=self.rolls, events=events)
        self.cheers = Cheers(events)
        self.sessions = Sessions(clock=self._clock)
        self.accounts = Accounts(sessions=self.sessions)
        self.catalog = IngredientCatalog()
        self.ratings = PanRatings()

    def _clock(self) -> datetime:
        return self.now

    @contextmanager
    def stamped(self) -> Iterator[None]:
        """Whatever is stored for the first time gets the evening's time, where the models take the real one."""

        def stamp(*_: object) -> None:
            for stored in db.session.new:
                if isinstance(stored, Pan | RaclottoSession):
                    stored.timestamp = self.now
                elif isinstance(stored, ProfilePictureHistory | PanPhoto | Party):
                    stored.created_at = self.now
                elif isinstance(stored, Ingredient):
                    stored.label_since = as_utc(self.now)

        event.listen(db.session, "before_flush", stamp)
        try:
            yield
        finally:
            event.remove(db.session, "before_flush", stamp)

    def person(self, name: str, colour: int, **profile: Any) -> User:
        user = self.accounts.create_user(name, None, PASSWORD)
        self.accounts.update_profile(user, {**profile, "profile_picture": _face(colour)})
        return user

    def session(self, host: User, name: str, guests: Sequence[User], only: set[str] | None = None) -> RaclottoSession:
        session = self.sessions.create(host, name)
        for guest in guests:
            self.sessions.join(guest, session)
        for kind, ingredients in ((1, _FILLS), (2, _SAUCES)):
            for ingredient, category, allergens, traits, more in ingredients:
                if only is None or ingredient in only:
                    fields = {
                        "name": ingredient,
                        "type": kind,
                        "allergens_checked": True,
                        "traits": traits.split(),
                        **{each: each == category for each in CATEGORIES},
                        **{each: each in allergens.split() for each in SUBSTANCES},
                        **more,
                    }
                    self.catalog.add(host, session, fields)
        return session

    def roll(self, user: User, session: RaclottoSession) -> Pan:
        options = RollOptions(num_fill=3, num_sauce=1, roll_cheese=True, roll_preparation_type=True)
        pan = self.rolls.roll(user, session.key, options).pan
        self.rate(pan)
        return pan

    def round(self, host: User, session: RaclottoSession) -> None:
        everybody = [member.id for member in session.members]
        options = RollOptions(num_fill=2, num_sauce=1, roll_cheese=True)
        served = self.rounds.roll(host, session, f"demo-{self.now.isoformat()}", everybody, options)
        for outcome in served.outcomes:
            self.rate(outcome.pan)

    def rate(self, pan: Pan) -> None:
        """Two or three at the table say what they think; most are kind. Whoever has no phone can't."""
        raters = sorted((each for each in pan.session.members if not each.seated), key=lambda user: user.id)
        for rater in self.rng.sample(raters, min(len(raters), self.rng.randint(2, 3))):
            self.ratings.rate(rater, pan, self.rng.choice((2, 3, 3, 4, 4, 4, 5, 5)))


def _begin(ends: datetime, length: timedelta) -> datetime:
    """When something of ``length`` began that ended at ``ends``, or as many hours earlier as keep the clocks steady.

    An hour that is missing or comes twice changes which events the app sees as recent.
    """
    while as_utc(ends.replace(fold=1)) - as_utc((ends - length).replace(fold=0)) != length:
        ends -= timedelta(hours=1)
    return (ends - length).replace(fold=0)


def fill(ends: datetime) -> None:
    """Fill the app's empty database with an evening that ended at ``ends``, and commit."""
    begin = _begin(ends, _LENGTH)
    rehearsed = _begin(begin - timedelta(days=7) + _REHEARSAL, _REHEARSAL)
    evening = _Evening(rehearsed)
    with evening.stamped():
        anna = evening.person("Anna", 0xC8553D, **_EVERYTHING, add_ingredient_of_the_hour=True)
        ben = evening.person("Ben", 0x3D7EA6, **_EVERYTHING)
        clara = evening.person("Clara", 0x6A994E, vegetarian=True)
        david = evening.person("David", 0xBC8034, **_EVERYTHING, nuts=False)
        emma = evening.person("Emma", 0x8E5EA2, vegan=True, vegetarian=False)
        hugo = evening.person("Hugo", 0x2A9D8F, **_EVERYTHING)
        ines = evening.person("Ines", 0xD1495B, **_EVERYTHING, language="en")

        rehearsal = evening.session(anna, "Probeessen", [ben, clara, hugo], _ELSEWHERE)
        for number, roller in enumerate((anna, ben, clara, hugo) * 2):
            evening.now = rehearsed + timedelta(minutes=10 + 9 * number)
            evening.roll(roller, rehearsal)
        evening.sessions.close(rehearsal, anna)

        evening.now = begin
        table = evening.session(anna, "Raclette bei Anna", [ben, clara, david, emma])
        PreparationTypes().add("Mit Honig gratiniert", table)
        diet = {flag: flag not in ("lactose", "meat") for flag in (*CATEGORIES, *SUBSTANCES)}
        evening.accounts.seat(anna, table, "Oma Gerda", diet)
        away = evening.session(hugo, "Raclette bei Hugo", [ines], _ELSEWHERE)
        Parties().link(table, away)

        pans = []
        guests = [ben, emma, anna, david, clara]
        for number, minute in enumerate(sorted({*_ROLLS, *_ROUNDS})):
            evening.now = begin + timedelta(minutes=minute)
            if minute in _ROUNDS:
                evening.round(anna, table)
            elif number % 3 == 2:
                evening.roll((hugo, ines)[number // 3 % 2], away)
            else:
                pans.append(evening.roll(guests[number % len(guests)], table))
            if minute == _ROUNDS[0]:
                evening.cheers.send(ines, away, table, "enjoy_your_meal")
        # At the end, so that it is still news when somebody looks at the demo.
        evening.now = begin + _LENGTH
        evening.cheers.send(hugo, away, table, "cheers")
        for pan in (pans[3], pans[-1]):
            PanPhotos().put(pan, _photo(evening.rng))
            db.session.flush()
    db.session.commit()


def _face(colour: int) -> str:
    """A smile in front of ``colour``, as an upload arrives: a PNG in a data URL."""
    side = 96
    back = colour.to_bytes(3)

    def pixel(x: float, y: float) -> bytes:
        eye = math.hypot(abs(x) - 0.25, y + 0.15) < 0.08
        smile = 0.36 < math.hypot(x, y - 0.02) < 0.44 and y > 0.16
        if eye or smile:
            return b"\x40\x2a\x20"
        return b"\xff\xe0\xb0" if math.hypot(x, y) < 0.72 else back

    at = [(2 * step + 1) / side - 1 for step in range(side)]
    rows = b"".join(b"\0" + b"".join(pixel(x, y) for x in at) for y in at)

    def chunk(name: bytes, body: bytes) -> bytes:
        return struct.pack(">I", len(body)) + name + body + struct.pack(">I", zlib.crc32(name + body))

    header = struct.pack(">IIBBBBB", side, side, 8, 2, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")
    return f"data:image/png;base64,{base64.b64encode(png).decode()}"


def _photo(rng: random.Random) -> bytes:
    """A pan seen from above, in coarse squares."""
    width, height = 60, 45
    colours = ((178, 58, 40), (92, 140, 60), (238, 214, 160))
    bites = [
        (rng.uniform(-0.6, 0.6), rng.uniform(-0.5, 0.5), rng.uniform(0.08, 0.2), rng.choice(colours)) for _ in range(14)
    ]

    def square(column: int, row: int) -> tuple[int, int, int]:
        x, y = (2 * column + 1) / width - 1, (2 * row + 1) / height - 1
        # The fourth power makes a rounded rectangle.
        edge = (abs(x) / 0.85) ** 4 + (abs(y) / 0.8) ** 4
        grain = rng.randint(-10, 10)
        if edge > 1:
            return 134 + grain, 92 + grain, 58 + grain
        if edge > 0.7:
            return 48, 46, 50
        for bite_x, bite_y, size, colour in bites:
            if math.hypot(x - bite_x, y - bite_y) < size:
                return colour
        return 242 + grain, 190 + grain, 78 + grain

    return _jpeg([[square(column, row) for column in range(width)] for row in range(height)])


def _jpeg(squares: list[list[tuple[int, int, int]]]) -> bytes:
    """The smallest JPEG there is: each 8x8 block has one colour, so it is its mean and an "end of block"."""

    def segment(marker: int, body: bytes) -> bytes:
        return bytes((0xFF, marker)) + (len(body) + 2).to_bytes(2) + body

    size = struct.pack(">HH", 8 * len(squares), 8 * len(squares[0]))
    # Means are differences of up to 8 bits, whose lengths 0 to 8 are written in 4 bits each; the "end of block" in 1.
    lengths = b"\x00" + bytes((0, 0, 0, 9)) + bytes(12) + bytes(range(9))
    ends = b"\x10" + bytes((1,)) + bytes(15) + b"\0"
    head = (
        b"\xff\xd8"
        + segment(0xE0, b"JFIF\0\1\1\0\0\1\0\1\0\0")
        + segment(0xDB, b"\0" + bytes([8]) * 64)
        + segment(0xC0, b"\x08" + size + b"\3\1\x11\0\2\x11\0\3\x11\0")
        + segment(0xC4, lengths)
        + segment(0xC4, ends)
        + segment(0xDA, b"\3\1\0\2\0\3\0\0\x3f\0")
    )
    bits = []
    before = [0, 0, 0]
    for row in squares:
        for red, green, blue in row:
            means = (
                round(0.299 * red + 0.587 * green + 0.114 * blue) - 128,
                round(-0.1687 * red - 0.3313 * green + 0.5 * blue),
                round(0.5 * red - 0.4187 * green - 0.0813 * blue),
            )
            for component, mean in enumerate(means):
                step, before[component] = mean - before[component], mean
                length = abs(step).bit_length()
                bits.append(f"{length:04b}")
                if length:
                    # A negative one is written as its ones' complement.
                    bits.append(f"{step if step > 0 else step + (1 << length) - 1:0{length}b}")
                bits.append("0")
    text = "".join(bits)
    text += "1" * (-len(text) % 8)
    data = int(text, 2).to_bytes(len(text) // 8)
    return head + data.replace(b"\xff", b"\xff\0") + b"\xff\xd9"


def config(environ: Mapping[str, str], file: Path) -> type[Config]:
    """The dev server's, on ``file`` whatever ``environ`` says."""
    return development_config(
        {
            "RACLOTTO_DATABASE_URL": f"sqlite:///{file}",
            "RACLOTTO_LOG_FILE": "demo.log",
            "RACLOTTO_ADMIN_PASSWORD": PASSWORD,
            "RACLOTTO_TIMEZONE": environ.get("RACLOTTO_TIMEZONE", ""),
        }
    )


def _make_room(file: Path) -> None:
    """Remove the last demo, and leave an empty file with the mark, so that a run that stops halfway leaves it too."""
    if file.is_symlink():
        raise NotTheDemo(f"{file} is a link; the demo only replaces a file of its own")
    if file.exists():
        try:
            with closing(sqlite3.connect(file, timeout=0)) as connection:
                if connection.execute("PRAGMA application_id").fetchone() != (MARK,):
                    raise NotTheDemo(f"{file} is no demo; move it away if you don't need it")
                # Only possible while nobody else has it open; it also takes the WAL file away.
                connection.execute("PRAGMA journal_mode = DELETE")
        except sqlite3.OperationalError as error:
            raise NotTheDemo(f"{file} is in use; stop the demo's server first") from error
        except sqlite3.DatabaseError as error:
            raise NotTheDemo(f"{file} is no database") from error
        file.unlink()
    file.parent.mkdir(exist_ok=True)
    with closing(sqlite3.connect(file)) as connection:
        connection.execute(f"PRAGMA application_id = {MARK}")


def main(environ: Mapping[str, str], folder: Path, ends: datetime | None = None) -> int:
    """Fill the demo's database in ``folder``, the instance folder of the dev server; without ``ends``, until now."""
    file = folder.resolve() / DATABASE
    try:
        _make_room(file)
    except NotTheDemo as error:
        print(error, file=sys.stderr)
        return 1
    App("raclotto-demo", db, config(environ, file))
    # Only now is the time zone the server's.
    fill(ends or datetime.now().replace(microsecond=0))
    print(f"Demo evening in {file}: sign in as Anna, Ben, Hugo, … or admin, password {PASSWORD}")
    return 0


if __name__ == "__main__":
    load_dotenv()
    sys.exit(main(os.environ, Path("instance")))
