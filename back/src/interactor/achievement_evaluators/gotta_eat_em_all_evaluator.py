from back.src.entity.achievement import Achievement
from back.src.entity.ingredient import IngredientType
from back.src.entity.pan import Pan
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.achievement_evaluator import AchievementEvaluator, EvaluationContext, EvaluationResult
from back.src.interactor.drawable import Drawable
from back.src.repository.pan_repository import PanRepository


class GottaEatEmAllEvaluator(AchievementEvaluator):
    """
    Evaluator for "Gotta eat'em all!" achievement.
    Description: "Esse alle Zutaten des Raclottos"
    (Eat all ingredients (FILL, not sauces) of the current session): every drawable fill, so one made
    unavailable no longer stands in the way.
    """

    def __init__(self, pans: PanRepository | None = None) -> None:
        self.pan_repository = pans or PanRepository()

    @staticmethod
    def _get_all_fill_ingredients_in_session(session: RaclottoSession) -> set[int]:
        return {fill.id for fill in Drawable(session).of_type(IngredientType.FILL)}

    def _get_fill_ingredients_used_by_user(self, user: User, session_key: str) -> set[int]:
        """Get all FILL ingredient IDs that the user has used in their pans in the current session."""
        # Get all pans from the session
        all_session_pans = self.pan_repository.by_session(session_key)
        # Filter to only pans created by this user
        user_pans = [pan for pan in all_session_pans if pan.user_id == user.id]

        # Collect all FILL ingredient IDs from user's pans
        used_fills = set()
        for pan in user_pans:
            if pan.ingredients:
                for ingredient in pan.ingredients:
                    if ingredient.type == IngredientType.FILL:
                        used_fills.add(ingredient.id)

        return used_fills

    def evaluate(self, pan: Pan, user: User, context: EvaluationContext) -> EvaluationResult:
        """Check if the user has eaten all FILL ingredients (not sauces) from the current session."""
        all_fills = self._get_all_fill_ingredients_in_session(context.session)

        if not all_fills:
            # No FILL ingredients exist, achievement cannot be unlocked
            return EvaluationResult(unlocked=False, progress=0.0)

        # Get FILL ingredients the user has used (including from the new pan)
        used_fills = self._get_fill_ingredients_used_by_user(user, context.session.key) & all_fills

        # Check if user has used all FILL ingredients
        unlocked = used_fills >= all_fills

        # Calculate progress
        progress = len(used_fills) / len(all_fills) if all_fills else 0.0

        return EvaluationResult(unlocked=unlocked, progress=progress)

    def calculate_progress(self, user: User, achievement: Achievement, context: EvaluationContext) -> float | None:
        """
        Calculate progress based on the ratio of FILL ingredients eaten to total FILL ingredients.
        Progress is a ratio of used_fills / total_fills.
        """
        all_fills = self._get_all_fill_ingredients_in_session(context.session)

        if not all_fills:
            return 0.0

        # Get FILL ingredients the user has used
        used_fills = self._get_fill_ingredients_used_by_user(user, context.session.key) & all_fills

        # Calculate progress as a ratio
        progress = len(used_fills) / len(all_fills)

        return min(1.0, progress)
