"""Pan photos: the photo an author adds to their pan, at most one per pan.

    PanPhotos().put(pan, uploaded)   # replaces the one before; PhotoRefused, ClosedSessionError
    PanPhotos().remove(pan)
    file = PanPhotos().file(key)     # what a photo's address serves

``put`` is the only way a photo gets into the database, and it stores only what ``clean_jpeg`` lets through:
none of the places, times and names that cameras and apps write into a file, whatever the client sent. Every
photo has an address of its own, so a replaced or removed one is gone from its address. A closed session takes
no photo, like any other change, but one can still be removed: it may show someone who doesn't want it there.
Who may is ``Permissions.photograph_pan`` / ``remove_photo``; nothing here checks.
Changes are flushed; the endpoint commits the request's transaction (ADR 0008).
"""

import secrets
from datetime import datetime

from back.src.driver.database import db
from back.src.entity.pan import Pan
from back.src.entity.pan_photo import PanPhoto
from back.src.interactor.clean_picture import NotAPicture, clean_jpeg
from back.src.interactor.profile_pictures import PictureFile
from back.src.interactor.sessions import refuse_if_closed
from back.src.repository.pan_photo_repository import PanPhotoRepository

# The browser scales a photo down to fit both (`photoFile.ts`).
MAX_PHOTO_BYTES = 200_000
# A small file can unpack to gigabytes on everyone's phone.
MAX_PHOTO_SIDE = 1280


class PhotoRefused(Exception):
    """The upload is no JPEG, or too large."""


class PanPhotos:
    def __init__(self) -> None:
        self._photos = PanPhotoRepository()

    def file(self, key: str) -> PictureFile | None:
        content = self._photos.content_by_key(key)
        return PictureFile(content, "image/jpeg") if content is not None else None

    def put(self, pan: Pan, photo: bytes) -> None:
        refuse_if_closed(pan.session)
        if len(photo) > MAX_PHOTO_BYTES:
            raise PhotoRefused(f"A photo may be at most {MAX_PHOTO_BYTES} bytes")
        try:
            picture = clean_jpeg(photo)
        except NotAPicture as error:
            raise PhotoRefused(f"The photo is no readable JPEG: {error}") from error
        if max(picture.width, picture.height) > MAX_PHOTO_SIDE:
            raise PhotoRefused(f"A photo may be at most {MAX_PHOTO_SIDE} pixels wide and high")
        # The row stays: a new one would be inserted before the old one is deleted, and a pan has one photo.
        if pan.photo is None:
            pan.photo = PanPhoto()
        pan.photo.key = secrets.token_urlsafe(16)
        pan.photo.content = picture.content
        pan.photo.created_at = datetime.now()
        self._flush(pan)

    def remove(self, pan: Pan) -> None:
        pan.photo = None
        self._flush(pan)

    @staticmethod
    def _flush(pan: Pan) -> None:
        db.session.flush()
        db.session.expire(pan, ["photo_key"])
