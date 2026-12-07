import unittest
from datetime import datetime, timedelta

from back.src.auth.throttle import GenerationLimit


class GenerationLimitTest(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 12, 7, 20, 0)
        self.limit = GenerationLimit(max_generations=5, window=timedelta(hours=1), clock=lambda: self.now)

    def generate(self, times: int, key: str = "1") -> None:
        for _ in range(times):
            self.assertIsNone(self.limit.take(key))
            self.now += timedelta(minutes=10)

    def test_the_sixth_generation_within_the_hour_waits_for_the_first_to_leave_it(self):
        self.generate(5)

        # The first, at 20:00, leaves the hour at 21:00; it is 20:50.
        self.assertEqual(self.limit.take("1"), timedelta(minutes=10))
        self.assertEqual(self.limit.take("1"), timedelta(minutes=10))

    def test_after_the_window_a_generation_may_start_again(self):
        self.generate(5)
        self.now += timedelta(minutes=10, seconds=1)

        self.assertIsNone(self.limit.take("1"))
        self.assertEqual(self.limit.take("1"), timedelta(minutes=9, seconds=59))

    def test_a_failed_generation_gives_its_place_back(self):
        self.generate(4)
        for _ in range(3):
            self.assertIsNone(self.limit.take("1"))
            self.limit.give_back("1")

        self.assertIsNone(self.limit.take("1"))
        self.assertIsNotNone(self.limit.take("1"))

    def test_concurrent_generations_take_their_places_before_they_finish(self):
        self.generate(4)

        self.assertIsNone(self.limit.take("1"))
        # The first is still drawing; the second is refused.
        self.assertIsNotNone(self.limit.take("1"))

    def test_users_are_counted_apart(self):
        self.generate(5)

        self.assertIsNone(self.limit.take("2"))

    def test_giving_back_without_a_generation_changes_nothing(self):
        self.limit.give_back("1")

        self.assertEqual(self.limit.tracked(), 0)
        self.generate(5)


if __name__ == "__main__":
    unittest.main()
