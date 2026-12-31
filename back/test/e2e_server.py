"""The production server for the end-to-end tests, with the same achievements on every day of the year.

    venv/bin/python -m back.test.e2e_server

Those that go by the calendar are listed but never earned: on New Year's Day the first pan would change the screenshots.
"""

import os

from dotenv import load_dotenv

from back.src.entity.achievement import AchievementKey
from back.src.interactor.achievement_evaluator import AchievementEvaluator, History
from back.src.interactor.achievement_registry import EVALUATORS
from back.src.main import create_app, serve


class _NeverEarned(AchievementEvaluator):
    def progress(self, history: History) -> float:
        return 0.0


if __name__ == "__main__":
    load_dotenv()
    for key in (AchievementKey.happy_new_year, AchievementKey.second_to_none, AchievementKey.easter_egg):
        EVALUATORS[key] = _NeverEarned()
    serve(create_app(os.environ))
