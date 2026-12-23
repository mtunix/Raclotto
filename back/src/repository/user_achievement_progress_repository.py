from collections.abc import Mapping

from sqlalchemy import select

from back.src.driver.database import db
from back.src.entity.user_achievement_progress import UserAchievementProgress
from back.src.repository.base_repository import BaseRepository


class UserAchievementProgressRepository(BaseRepository[UserAchievementProgress]):
    """Repository for UserAchievementProgress entities."""

    def __init__(self) -> None:
        super().__init__(UserAchievementProgress)

    def of_user(self, user_id: int) -> dict[int, float]:
        """The user's stored progress by achievement id."""
        rows = db.session.execute(
            select(UserAchievementProgress.achievement_id, UserAchievementProgress.progress_value).where(
                UserAchievementProgress.user_id == user_id
            )
        )
        return dict(rows.tuples().all())

    def store(self, progress: Mapping[tuple[int, int], float]) -> None:
        """Create or update the progress of each (user id, achievement id), clamped to 0.0 to 1.0."""
        if not progress:
            return
        user_ids = {user_id for user_id, _ in progress}
        rows = db.session.query(UserAchievementProgress).filter(UserAchievementProgress.user_id.in_(user_ids))
        stored = {(row.user_id, row.achievement_id): row for row in rows}
        for (user_id, achievement_id), value in progress.items():
            clamped = max(0.0, min(1.0, value))
            row = stored.get((user_id, achievement_id))
            if row is not None:
                row.progress_value = clamped
            else:
                db.session.add(
                    UserAchievementProgress(user_id=user_id, achievement_id=achievement_id, progress_value=clamped)
                )
