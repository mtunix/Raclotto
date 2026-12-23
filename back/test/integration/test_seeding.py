from back.src.driver.database import db
from back.src.driver.seed_data import LEVELS
from back.src.driver.seeding import seed_admin, seed_defaults
from back.src.entity.achievement import AchievementKey
from back.src.entity.level import Level
from back.src.interactor.accounts import Accounts
from back.src.repository.achievement_repository import AchievementRepository
from back.src.repository.level_repository import LevelRepository
from back.src.repository.user_repository import UserRepository
from back.test.support import AppTest


class TestSeedDefaults(AppTest):
    """Every test starts with the defaults seeded once."""

    def test_seeding_again_writes_nothing(self):
        with self.recorded_writes() as writes:
            seed_defaults()

        self.assertEqual(writes, [])

    def test_seeding_again_finds_each_achievement_by_its_key(self):
        first_blood = AchievementRepository().by_title("First Blood!")
        assert first_blood is not None
        first_blood.title = "Renamed"
        first_blood.value = 1
        db.session.commit()

        seed_defaults()

        self.assertEqual(len(AchievementRepository().all()), len(AchievementKey))
        self.assertEqual((first_blood.title, first_blood.value), ("First Blood!", 10))

    def test_seeding_again_brings_a_levels_required_experience_back_to_the_seed(self):
        seed = LEVELS[1]
        level = db.session.query(Level).filter_by(name=seed.name).one()
        level.required_experience = 1
        db.session.commit()

        seed_defaults()

        db.session.expire_all()
        self.assertEqual(db.session.get_one(Level, level.id).required_experience, seed.required_experience)


class TestSeedAdmin(AppTest):
    def test_creates_an_admin_at_the_lowest_level(self):
        seed_admin("first-boot")

        admin = UserRepository().by_name("admin")
        assert admin is not None
        self.assertTrue(admin.is_admin)
        self.assertEqual(admin.level_id, LevelRepository().all_ordered()[0].id)
        self.assertEqual(Accounts().sign_in("admin", "first-boot"), admin)

    def test_leaves_an_existing_admin_and_their_password_alone(self):
        seed_admin("first-boot")

        with self.recorded_writes() as writes:
            seed_admin("second-boot")

        self.assertEqual(writes, [])

    def test_without_a_password_creates_none_and_warns(self):
        with self.assertLogs(level="WARNING") as logs:
            seed_admin(None)

        self.assertIsNone(UserRepository().by_name("admin"))
        self.assertTrue(any("RACLOTTO_ADMIN_PASSWORD" in line for line in logs.output), logs.output)
