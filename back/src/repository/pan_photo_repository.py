from sqlalchemy import select

from back.src.driver.database import db
from back.src.entity.pan_photo import PanPhoto
from back.src.repository.base_repository import BaseRepository


class PanPhotoRepository(BaseRepository[PanPhoto]):
    """Repository for PanPhoto entities."""

    def __init__(self) -> None:
        super().__init__(PanPhoto)

    def content_by_key(self, key: str) -> bytes | None:
        return db.session.scalar(select(PanPhoto.content).where(PanPhoto.key == key))
