from datetime import date

from back.src.driver.database import db
from back.src.entity.achievement import AchievementKey
from back.src.interactor.card_frames import CardFrames, FrameLocked
from back.src.repository.achievement_repository import AchievementRepository
from back.src.repository.level_repository import LevelRepository
from back.test.support import AppTest

SUMMER = date(2026, 7, 1)
NEW_YEARS_EVE = date(2026, 12, 31)


class CardFramesTest(AppTest):
    def setUp(self):
        super().setUp()
        self.levels = LevelRepository().all_ordered()
        self.ana = self.make_user("ana")

    def frames(self, today: date = SUMMER) -> CardFrames:
        return CardFrames(today=lambda: today)

    def unlocked(self, today: date = SUMMER) -> set[tuple[str, str]]:
        return {(o.slot, o.value) for o in self.frames(today).options(self.ana) if o.unlocked}

    def reach(self, rank: int) -> None:
        level = self.levels[rank - 1]
        self.ana.experience_points, self.ana.level_id = level.required_experience, level.id
        db.session.commit()

    def earn(self, key: AchievementKey) -> None:
        self.ana.achievements.append(next(a for a in AchievementRepository().all() if a.key == key))
        db.session.commit()

    def test_a_new_user_wears_only_the_free_options(self):
        self.assertEqual(self.unlocked(), {("style", "solid"), ("effect", "none")})

    def test_levels_unlock_in_steps(self):
        self.reach(3)
        self.assertIn(("style", "dashed"), self.unlocked())
        self.assertNotIn(("texture", "cheese"), self.unlocked())

        self.reach(7)
        self.assertTrue({("texture", "cheese"), ("effect", "glow")} <= self.unlocked())
        self.assertNotIn(("effect", "shimmer"), self.unlocked())

        self.reach(len(self.levels))
        self.assertTrue({("texture", "two-tone"), ("effect", "shimmer"), ("effect", "aurora")} <= self.unlocked())

    def test_an_option_names_the_level_that_unlocks_it(self):
        glow = next(o for o in self.frames().options(self.ana) if o.value == "glow")

        self.assertEqual(glow.level, self.levels[6])

    def test_an_achievement_unlocks_its_texture_at_any_level(self):
        self.earn(AchievementKey.steakholder)

        self.assertIn(("texture", "grill"), self.unlocked())
        self.assertNotIn(("texture", "leaf"), self.unlocked())

    def test_a_seasonal_texture_is_anyones_in_its_season_only(self):
        self.assertNotIn(("texture", "frost"), self.unlocked(SUMMER))
        self.assertTrue({("texture", "frost"), ("texture", "fireworks")} <= self.unlocked(NEW_YEARS_EVE))
        self.assertNotIn(("texture", "fireworks"), self.unlocked(date(2026, 12, 8)))

    def test_choosing_a_locked_option_is_refused(self):
        for changes in ({"border_style": "dotted"}, {"border_texture": "sparkle"}, {"border_effect": "aurora"}):
            with self.subTest(changes), self.assertRaises(FrameLocked):
                self.frames().refuse_locked(self.ana, changes)

    def test_taking_off_or_keeping_what_is_worn_is_never_refused(self):
        self.ana.border_texture = "frost"

        self.frames(SUMMER).refuse_locked(self.ana, {"border_texture": "frost", "border_style": "solid"})
        self.frames(SUMMER).refuse_locked(self.ana, {"border_texture": None, "name": "ana b"})
