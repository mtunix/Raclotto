"""Profile pictures: add or generate a user's next picture and choose the one generation starts from.

    picture = ProfilePictures().add(user, ProfilePictures().clean(uploaded))   # or None, which shows none
    picture = ProfilePictures().generate_for_level(user, level_id)   # a level the user has reached
    file = ProfilePictures().file(key)                               # what a picture's address serves
    ProfilePictures().clean_stored()                                 # at every start: old uploads nobody cleaned yet

Only a ``CleanPicture`` can be added, so it holds nothing a camera or an app wrote beside the
picture; what that can't read is refused. Old uploads that can't be cleaned are kept and shown as they are, but
never sent to the image model.

Behind it: the image model (Gemini, unless ``set_image_generator`` replaced it),
the level prompt, the candidate picture sent along as a reference and the new
history entry. Nothing here commits but generation: it commits the request's transaction before the
model is called, so the database isn't locked while it draws (ADR 0007); the request commits the picture.
``clean_stored`` runs outside a request and commits each picture itself.
"""

import base64
import binascii
import logging
import os
import re
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from enum import Enum
from typing import Any, Protocol

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from back.src.driver.database import commit_before_slow_work, db, empty_wal
from back.src.entity.level import Level
from back.src.entity.profile_picture_history import ProfilePictureHistory
from back.src.entity.user import User
from back.src.interactor.clean_picture import CleanPicture, NotAPicture, clean_picture
from back.src.interactor.levels import Levels
from back.src.repository.level_repository import LevelRepository
from back.src.repository.profile_picture_history_repository import ProfilePictureHistoryRepository

logger = logging.getLogger(__name__)

# What may be served as a picture: never an SVG, which can carry scripts.
_DATA_URL = re.compile(r"data:(image/(?:png|jpeg|webp|gif));base64,(.+)", re.DOTALL)
_ANY_DATA_URL = re.compile(r"data:[^,]*;base64,(.+)", re.DOTALL)


def _stored(entry: ProfilePictureHistory) -> re.Match[str] | None:
    """Its type and its base64 data; None for a removed picture or a path the oldest rows hold."""
    return _DATA_URL.fullmatch(entry.profile_picture or "")


@dataclass(frozen=True)
class PictureFile:
    content: bytes
    mime_type: str


class ImageGenerator(Protocol):
    @property
    def available(self) -> bool:
        """Whether the generator is configured."""
        ...

    # `contents` holds google-genai content parts; the SDK is an optional import.
    def generate(self, contents: list[Any]) -> str | None:
        """The first image generated for `contents` (the prompt, then reference pictures), base64-encoded."""
        ...


class GeminiImageGenerator:
    """Google Gemini's image model; unavailable without an API key or the google-genai package."""

    def __init__(self, api_key: str | None):
        self.client = None
        try:
            import google.genai as genai
        except ImportError:
            logger.error("google-genai package not installed")
            return
        if not api_key:
            logger.warning("GOOGLE_GENAI_API_KEY environment variable not set")
            return
        self.client = genai.Client(api_key=api_key)

    @property
    def available(self) -> bool:
        return self.client is not None

    def generate(self, contents: list[Any]) -> str | None:
        assert self.client is not None  # callers check `available` first
        response = self.client.models.generate_content(
            model="gemini-2.5-flash-image",
            contents=contents,
        )
        if response and response.parts:
            for part in response.parts:
                if part.inline_data is not None:
                    try:
                        image = part.as_image()
                        if image and hasattr(image, "image_bytes") and image.image_bytes:
                            return base64.b64encode(image.image_bytes).decode("utf-8")
                    except Exception as e:
                        logger.error(f"Failed to process image from response: {e}")
                        continue
        return None


_generator: ImageGenerator | None = None


def image_generator() -> ImageGenerator:
    """Gemini with GOOGLE_GENAI_API_KEY, unless `set_image_generator` replaced it."""
    global _generator
    if _generator is None:
        _generator = GeminiImageGenerator(os.getenv("GOOGLE_GENAI_API_KEY"))
    return _generator


def set_image_generator(generator: ImageGenerator | None) -> ImageGenerator | None:
    """Replace the generator (tests); None goes back to Gemini. Returns the previous one."""
    global _generator
    previous, _generator = _generator, generator
    return previous


def file_of(entry: ProfilePictureHistory) -> PictureFile | None:
    stored = _stored(entry)
    return PictureFile(content=base64.b64decode(stored[2]), mime_type=stored[1]) if stored else None


def _data_url(picture: CleanPicture) -> str:
    return f"data:{picture.mime_type};base64,{base64.b64encode(picture.content).decode()}"


def _reason(error: Exception) -> str:
    """The database's own message, cut short: SQLAlchemy's adds the statement, and either may hold the whole picture."""
    return str(getattr(error, "orig", None) or error)[:100]


class PictureError(Exception):
    """No picture. ``kind`` says why."""

    class Kind(Enum):
        UNAVAILABLE = "unavailable"
        FAILED = "failed"
        NO_IMAGE = "no_image"
        UNKNOWN_LEVEL = "unknown_level"
        NOT_REACHED = "not_reached"
        NOT_FOUND = "not_found"
        NOT_YOURS = "not_yours"
        UNREADABLE = "unreadable"

    def __init__(self, kind: Kind, detail: str):
        super().__init__(detail)
        self.kind = kind
        self.detail = detail


class ProfilePictures:
    def __init__(self, generator: ImageGenerator | None = None, clean: Callable[[bytes], CleanPicture] = clean_picture):
        """``generator`` defaults to the app's, looked up on each generation."""
        self._generator = generator
        self._clean_picture = clean
        self._history = ProfilePictureHistoryRepository()
        self._levels = LevelRepository()

    @property
    def available(self) -> bool:
        return self._image_generator().available

    def file(self, key: str) -> PictureFile | None:
        """The picture with this key, whoever asks; None if there is none."""
        entry = self._history.by_key(key)
        return file_of(entry) if entry is not None else None

    def clean_stored(self) -> None:
        """Clean the pictures that were stored as they were sent, one transaction each, so a stop loses nothing.

        One that changes gets a new address, as browsers keep the old one's for a year. One that can't be cleaned
        stays as it is, is named in the log, and is tried again at the next start. Nothing here stops the start.
        """
        try:
            self._clean_each(self._history.to_clean())
        except SQLAlchemyError as error:
            db.session.rollback()
            logger.error("Stopped cleaning profile pictures; the next start goes on: %s", _reason(error))
        # At every start: the one before may have been stopped, or failed at it.
        if not empty_wal():
            logger.warning("The WAL file may still hold pictures as they were uploaded; the next start tries again")

    def _clean_each(self, pictures: Sequence[tuple[int, int]]) -> None:
        db.session.commit()
        kept = 0
        for picture_id, user_id in pictures:
            # So the old picture's bytes aren't left behind in the file. Also takes the lock: waiting for it in vain
            # is no fault of the picture's.
            db.session.execute(text("PRAGMA secure_delete = ON"))
            try:
                stored = self._history.data_url(picture_id)
                clean = _data_url(self._read(stored))
            # Whatever a picture does to the cleaner or the database, the app has to start.
            except Exception as error:
                db.session.rollback()
                kept += 1
                logger.warning(
                    "Profile picture %s of user %s can't be cleaned: %s", picture_id, user_id, _reason(error)
                )
                continue
            self._history.mark_clean(picture_id, clean if clean != stored else None)
            db.session.commit()
        if len(pictures) > kept:
            logger.warning("Cleaned %s stored profile pictures of their metadata", len(pictures) - kept)
        if kept:
            logger.warning("%s profile pictures can't be cleaned and stay as they were uploaded, listed above", kept)

    def clean(self, picture: str) -> CleanPicture:
        """The picture in an uploaded data URL. Slow for a large one: call it before anything takes the write lock."""
        try:
            return self._read(picture)
        except NotAPicture as error:
            raise PictureError(PictureError.Kind.UNREADABLE, f"The picture can't be read: {error}") from error

    def add(self, user: User, picture: CleanPicture | None) -> ProfilePictureHistory:
        """Show ``picture`` from now on; None shows none."""
        return self._add(user, picture, user.level_id)

    def generate_for_level(self, user: User, level_id: int | None = None) -> ProfilePictureHistory:
        """The user's candidate picture redrawn for a level they reached, theirs by default, added to their history."""
        generator = self._available_generator()
        level = self._reached(user, level_id if level_id is not None else user.level_id)
        contents: list[Any] = [self._prompt(user, level)]
        reference = self._history.get_candidate_by_user_id(user.id)
        if reference is not None and (stored := _stored(reference)):
            if not reference.is_clean:
                raise PictureError(PictureError.Kind.UNREADABLE, "The picture to start from can't be cleaned")
            contents.append({"inline_data": {"mime_type": stored[1], "data": stored[2]}})
        return self._add(user, self._generate(generator, contents), level.id)

    def generate_from_prompt(self, user: User, prompt: str) -> ProfilePictureHistory:
        """A picture drawn from ``prompt`` alone, added to the user's history."""
        return self._add(user, self._generate(self._available_generator(), [prompt]), user.level_id)

    def choose_candidate(self, user: User, picture_id: int) -> None:
        """Make one of the user's pictures the one the next generation starts from."""
        picture = self._history.by_id(picture_id)
        if picture is None:
            raise PictureError(PictureError.Kind.NOT_FOUND, "The specified picture does not exist")
        if picture.user_id != user.id:
            raise PictureError(PictureError.Kind.NOT_YOURS, "You can only set your own pictures as candidates")
        self._history.set_candidate(picture)

    def _image_generator(self) -> ImageGenerator:
        return self._generator if self._generator is not None else image_generator()

    def _available_generator(self) -> ImageGenerator:
        generator = self._image_generator()
        if not generator.available:
            raise PictureError(PictureError.Kind.UNAVAILABLE, "Google Gemini API is not properly configured")
        return generator

    def _generate(self, generator: ImageGenerator, contents: list[Any]) -> CleanPicture:
        commit_before_slow_work()
        try:
            image = generator.generate(contents)
        except Exception as e:
            logger.exception("Image generation failed")
            raise PictureError(PictureError.Kind.FAILED, str(e)) from e
        if not image:
            raise PictureError(PictureError.Kind.NO_IMAGE, "Gemini API did not return a valid image")
        try:
            return self.clean(f"data:;base64,{image}")
        except PictureError as error:
            raise PictureError(PictureError.Kind.NO_IMAGE, f"Gemini API: {error.detail}") from error

    def _add(self, user: User, picture: CleanPicture | None, level_id: int | None) -> ProfilePictureHistory:
        # Until the user chooses one, their first picture is the one generation starts from.
        is_candidate = not self._history.has_marked_candidate(user.id)
        data_url = _data_url(picture) if picture is not None else None
        return self._history.add_profile_picture(user.id, data_url, level_id, is_candidate)

    def _read(self, data_url: str) -> CleanPicture:
        picture = _ANY_DATA_URL.fullmatch(data_url)
        if picture is None:
            raise NotAPicture("It isn't base64")
        try:
            return self._clean_picture(base64.b64decode(picture[1]))
        except binascii.Error as error:
            raise NotAPicture(f"It isn't base64: {error}") from error

    def _reached(self, user: User, level_id: int | None) -> Level:
        level = self._levels.by_id(level_id) if level_id is not None else None
        if level is None:
            raise PictureError(PictureError.Kind.UNKNOWN_LEVEL, f"Level {level_id} does not exist")
        current = Levels().progress_of(user).level
        if current is None or level.required_experience > current.required_experience:
            raise PictureError(PictureError.Kind.NOT_REACHED, f"Level {level_id} is above the user's")
        return level

    def _prompt(self, user: User, level: Level) -> str:
        levels = self._levels.all_ordered()
        total = len(levels)
        rank = next(rank for rank, other in enumerate(levels, 1) if other.id == level.id)
        label = level.label_de if user.language.lower() == "de" else level.label_en
        return (
            f"adjust the picture to show the original person which has now achieved the rank {label} which "
            f"corresponds to rank {rank} of {total} of the progression in raclotto. Please be a little bit over the "
            f"top and unhinged. Raclotto is a combination of raclette and lotto. Make sure to include the {label} "
            f"in the picture as best as possible. Please keep in mind that the image should be suitable to be "
            f"displayed in a circular format as an avatar."
        )
