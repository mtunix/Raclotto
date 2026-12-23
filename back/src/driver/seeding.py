"""What the app needs in its database: levels, achievements, a default preparation type and an admin.

Runs at every start, after the migrations. The data is in `seed_data.py`.
"""

import logging

from back.src.driver.database import db
from back.src.driver.seed_data import ACHIEVEMENTS, LEVELS
from back.src.entity.achievement import Achievement
from back.src.entity.level import Level
from back.src.entity.preparation_type import PreparationType
from back.src.interactor.accounts import AccountError, Accounts
from back.src.repository.achievement_repository import AchievementRepository
from back.src.repository.level_repository import LevelRepository
from back.src.repository.preparation_type_repository import PreparationTypeRepository
from back.src.repository.user_repository import UserRepository

DEFAULT_PREPARATION_TYPE = "Raclotto Pfanne"


def seed_defaults() -> None:
    """Create the levels, achievements and default preparation type that are missing, and update the seeded ones."""
    _seed_levels()
    _seed_achievements()
    _seed_preparation_types()
    db.session.commit()


def seed_admin(password: str | None) -> None:
    """Create the user `admin` if there is no admin yet, whatever their name; an existing one is left alone.

    Runs after `seed_defaults`: the admin starts at the lowest level.
    """
    if UserRepository().any_admin():
        return
    if not password:
        logging.warning("No admin user exists and RACLOTTO_ADMIN_PASSWORD is not set; none was created")
        return
    try:
        Accounts().create_user("admin", "admin@raclotto.local", password, is_admin=True)
    except AccountError:
        # Not worth keeping the app from starting, nor a reason to promote whoever has the name.
        logging.warning("No admin user exists, but the name or email of the user to create is taken; none was created")
        return
    db.session.commit()
    logging.info("Admin user created successfully")


def _seed_levels() -> None:
    """Of a level that exists, only the required experience is updated."""
    existing = {level.name: level for level in LevelRepository().all()}
    created = 0
    for seed in LEVELS:
        level = existing.get(seed.name)
        if level is None:
            level = Level(
                name=seed.name,
                required_experience=seed.required_experience,
                label_en=seed.label_en,
                label_de=seed.label_de,
            )
            db.session.add(level)
            created += 1
        elif level.required_experience != seed.required_experience:
            level.required_experience = seed.required_experience
            logging.info(f"Updated level: {seed.name}")
    if created:
        logging.info(f"Initialized {created} levels")


def _seed_achievements() -> None:
    existing = {achievement.key: achievement for achievement in AchievementRepository().all()}
    created = 0
    for seed in ACHIEVEMENTS:
        achievement = existing.get(seed.key)
        if achievement is None:
            achievement = Achievement(key=seed.key)
            db.session.add(achievement)
            created += 1
        achievement.title = seed.title
        achievement.value = seed.value
        achievement.hidden = seed.hidden
    if created:
        logging.info(f"Initialized {created} achievements")


def _seed_preparation_types() -> None:
    if any(default.name == DEFAULT_PREPARATION_TYPE for default in PreparationTypeRepository().defaults()):
        return
    # Without a session it is a default, offered in every one.
    db.session.add(PreparationType(name=DEFAULT_PREPARATION_TYPE, session_id=None))
    logging.info(f"Default preparation type '{DEFAULT_PREPARATION_TYPE}' created successfully")
