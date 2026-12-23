from datetime import date, timedelta

from back.src.entity.ingredient import IngredientTrait
from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class EasterEggEvaluator(AchievementEvaluator):
    """ "Easter Egg": a pan in the session with an egg, made on Easter Sunday or Monday."""

    def progress(self, history: History) -> float:
        for pan in history.pans:
            sunday = easter_sunday(pan.timestamp.year)
            at_easter = pan.timestamp.date() in (sunday, sunday + timedelta(days=1))
            if at_easter and any(i.counts_as(IngredientTrait.EGG) for i in pan.ingredients):
                return 1.0
        return 0.0


def easter_sunday(year: int) -> date:
    """In the Gregorian calendar (the "anonymous" algorithm, Meeus/Jones/Butcher)."""
    golden = year % 19
    century, in_century = divmod(year, 100)
    moon_shift = (century - (century + 8) // 25 + 1) // 3
    epact = (19 * golden + century - century // 4 - moon_shift + 15) % 30
    weekday = (32 + 2 * (century % 4) + 2 * (in_century // 4) - epact - in_century % 4) % 7
    correction = (golden + 11 * epact + 22 * weekday) // 451
    month, day = divmod(epact + weekday - 7 * correction + 114, 31)
    return date(year, month, day + 1)
