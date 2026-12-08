"""Card frames: how a user's pan cards are framed, and what it takes to wear each part.

    options = CardFrames().options(user)                 # every option, with what unlocks it
    CardFrames().refuse_locked(user, {"border_effect": "glow"})   # FrameLocked unless unlocked
    texture = shown_texture(user.border_texture, today)  # out of season: none

A frame has three slots: the ring's style, the texture of the accent strip and an effect. Each
option is free, unlocked by a level (counted from the lowest), by an achievement that can't be
lost again, or worn only in its season, by anyone. Levels only rise, so an unlock stays; a seasonal
texture stays chosen but shows only in its season.
"""

from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import date
from typing import Any, Literal, get_args

from back.src.entity.achievement import AchievementKey
from back.src.entity.level import Level
from back.src.entity.user import User
from back.src.interactor.levels import Levels
from back.src.repository.level_repository import LevelRepository

FrameSlot = Literal["style", "texture", "effect"]
BorderStyle = Literal["solid", "dashed", "dotted", "double"]
BorderTexture = Literal[
    "cheese",
    "bread",
    "sauce-01",
    "sauce-02",
    "herbs-01",
    "herbs-02",
    "two-tone",
    "sparkle",
    "stack",
    "grill",
    "leaf",
    "confetti",
    "frost",
    "fireworks",
]
BorderEffect = Literal["none", "glow", "shimmer", "aurora"]
Season = Literal["winter", "new_year"]

BORDER_STYLES: tuple[str, ...] = get_args(BorderStyle)
BORDER_TEXTURES: tuple[str, ...] = get_args(BorderTexture)
BORDER_EFFECTS: tuple[str, ...] = get_args(BorderEffect)

DEFAULT_BORDER_STYLE: BorderStyle = "solid"
DEFAULT_BORDER_EFFECT: BorderEffect = "none"

# The user field each slot is stored in.
FIELDS: dict[FrameSlot, str] = {"style": "border_style", "texture": "border_texture", "effect": "border_effect"}


@dataclass(frozen=True)
class Unlock:
    """What it takes to wear an option; all None: anyone, any time."""

    # 1 is the lowest level.
    level_rank: int | None = None
    achievement: AchievementKey | None = None
    season: Season | None = None


@dataclass(frozen=True)
class FrameOption:
    slot: FrameSlot
    value: str
    unlocked: bool
    # The level `unlock.level_rank` names; None while no such level exists.
    level: Level | None
    achievement: AchievementKey | None
    season: Season | None


_FREE = Unlock()
CATALOG: dict[FrameSlot, dict[str, Unlock]] = {
    "style": {
        "solid": _FREE,
        "dashed": Unlock(level_rank=3),
        "dotted": Unlock(level_rank=3),
        "double": Unlock(level_rank=3),
    },
    "texture": {
        "cheese": Unlock(level_rank=5),
        "bread": Unlock(level_rank=5),
        "sauce-01": Unlock(level_rank=5),
        "sauce-02": Unlock(level_rank=5),
        "herbs-01": Unlock(level_rank=5),
        "herbs-02": Unlock(level_rank=5),
        "two-tone": Unlock(level_rank=9),
        "sparkle": Unlock(achievement=AchievementKey.pantastic),
        "stack": Unlock(achievement=AchievementKey.stack_overflow),
        "grill": Unlock(achievement=AchievementKey.steakholder),
        "leaf": Unlock(achievement=AchievementKey.biotonne),
        "confetti": Unlock(achievement=AchievementKey.gotta_eat_em_all),
        "frost": Unlock(season="winter"),
        "fireworks": Unlock(season="new_year"),
    },
    "effect": {
        "none": _FREE,
        "glow": Unlock(level_rank=7),
        "shimmer": Unlock(level_rank=12),
        "aurora": Unlock(level_rank=16),
    },
}


def in_season(season: Season, today: date) -> bool:
    if season == "winter":
        return today.month in (12, 1, 2)
    return (today.month == 12 and today.day >= 26) or (today.month == 1 and today.day <= 6)


def shown_texture(texture: str | None, today: date) -> str | None:
    """The texture a card shows: a known one, and a seasonal one only in its season."""
    unlock = CATALOG["texture"].get(texture) if texture is not None else None
    if unlock is None or (unlock.season is not None and not in_season(unlock.season, today)):
        return None
    return texture


class FrameLocked(Exception):
    """An option the user hasn't unlocked, or a seasonal one out of its season."""

    def __init__(self, slot: FrameSlot, value: str):
        super().__init__(f"The {slot} {value!r} is locked")
        self.slot = slot
        self.value = value


class CardFrames:
    def __init__(self, today: Callable[[], date] = date.today):
        self._today = today
        self._levels = LevelRepository()

    def options(self, user: User) -> list[FrameOption]:
        """Every option of every slot, in the catalog's order."""
        ordered = self._levels.all_ordered()
        rank = self._rank(user, ordered)
        held = self._held(user)
        today = self._today()
        return [
            FrameOption(
                slot=slot,
                value=value,
                unlocked=self._unlocked(unlock, rank, held, today),
                level=ordered[unlock.level_rank - 1]
                if unlock.level_rank and unlock.level_rank <= len(ordered)
                else None,
                achievement=unlock.achievement,
                season=unlock.season,
            )
            for slot, values in CATALOG.items()
            for value, unlock in values.items()
        ]

    def refuse_locked(self, user: User, changes: Mapping[str, Any]) -> None:
        """Raise ``FrameLocked`` for an option among ``changes`` the user may not wear; None takes a texture off."""
        ordered: list[Level] | None = None
        for slot, field in FIELDS.items():
            value = changes.get(field)
            if value is None or value == getattr(user, field):
                continue
            unlock = CATALOG[slot].get(value)
            if unlock is None:
                raise FrameLocked(slot, value)
            if ordered is None:
                ordered = self._levels.all_ordered()
            if not self._unlocked(unlock, self._rank(user, ordered), self._held(user), self._today()):
                raise FrameLocked(slot, value)

    @staticmethod
    def _rank(user: User, ordered: list[Level]) -> int:
        level = Levels().progress_of(user).level
        return next((rank for rank, other in enumerate(ordered, 1) if level and other.id == level.id), 0)

    @staticmethod
    def _held(user: User) -> set[str]:
        return {achievement.key for achievement in user.achievements if achievement.key}

    @staticmethod
    def _unlocked(unlock: Unlock, rank: int, held: set[str], today: date) -> bool:
        if unlock.level_rank is not None and rank < unlock.level_rank:
            return False
        if unlock.achievement is not None and unlock.achievement not in held:
            return False
        return unlock.season is None or in_season(unlock.season, today)
