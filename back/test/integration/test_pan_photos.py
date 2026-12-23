import secrets
from unittest import mock

from sqlalchemy import func, select

from back.src.driver.database import db
from back.src.entity.pan import Pan
from back.src.entity.pan_photo import PanPhoto
from back.src.interactor.pan_photos import MAX_PHOTO_BYTES, MAX_PHOTO_SIDE, PanPhotos, PhotoRefused
from back.src.interactor.pans import Pans
from back.src.interactor.profile_pictures import ProfilePictures
from back.src.interactor.sessions import ClosedSessionError, Sessions
from back.src.repository.profile_picture_history_repository import ProfilePictureHistoryRepository
from back.test.support import AppTest
from back.test.unit.interactor.test_clean_picture import EXIF, METADATA, PLAIN, START, frame


class PanPhotosTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.session = self.make_session("s1", creator=self.ana)
        self.pan = self.make_pan(self.ana, self.session, [self.make_ingredient(self.session, "Potato")])
        self.photos = PanPhotos()

    def put(self, photo: bytes = PLAIN) -> str:
        self.photos.put(self.pan, photo)
        db.session.commit()
        assert self.pan.photo_key is not None
        return self.pan.photo_key

    def served(self, key: str) -> bytes | None:
        file = self.photos.file(key)
        return file.content if file is not None else None

    def stored(self) -> int:
        return db.session.scalar(select(func.count(PanPhoto.id))) or 0

    def test_no_metadata_is_stored_or_served_whatever_the_client_sent(self):
        dirty = START + b"".join(METADATA.values()) + PLAIN[2:] + EXIF

        key = self.put(dirty)

        self.assertEqual(db.session.scalars(select(PanPhoto.content)).all(), [PLAIN])
        self.assertEqual(self.served(key), PLAIN)

    def test_a_new_photo_replaces_the_one_before_under_another_address(self):
        other = PLAIN.replace(frame(), frame(100, 50))
        before = self.put()
        after = self.put(other)

        self.assertNotEqual(before, after)
        self.assertEqual((self.served(before), self.served(after)), (None, other))
        self.assertEqual(self.stored(), 1)

    def test_nobody_can_guess_an_address_from_the_pan_or_the_photo(self):
        with mock.patch("back.src.interactor.pan_photos.secrets.token_urlsafe", wraps=secrets.token_urlsafe) as random:
            key = self.put()

        # 128 bits, as the address of a profile picture has.
        random.assert_called_once_with(16)
        self.assertEqual(len(key), 22)
        self.assertNotEqual(self.put(), key)

    def test_a_removed_photo_is_gone_and_removing_it_again_changes_nothing(self):
        key = self.put()

        for _ in range(2):
            self.photos.remove(self.pan)
            db.session.commit()

            self.assertEqual((self.pan.photo_key, self.served(key), self.stored()), (None, None, 0))

    def test_a_photo_goes_with_its_pan(self):
        self.put()

        Pans().delete(self.pan)
        db.session.commit()

        self.assertEqual(self.stored(), 0)

    def test_a_photo_goes_with_its_session(self):
        self.put()
        db.session.expire_all()

        with self.recorded_statements() as statements:
            Sessions().delete(self.session, self.ana)
            db.session.commit()

        self.assertEqual(self.stored(), 0)
        self.assertEqual([s for s in statements if "pan_photo.content" in s], [])

    def test_a_closed_session_takes_no_photo_but_lets_one_be_removed(self):
        key = self.put()
        Sessions().close(self.session, self.ana)
        db.session.commit()

        with self.assertRaises(ClosedSessionError):
            self.photos.put(self.pan, PLAIN)
        self.assertEqual(self.pan.photo_key, key)

        self.photos.remove(self.pan)
        self.assertIsNone(self.pan.photo_key)

    def test_too_large_or_unreadable_a_photo_is_refused_and_the_old_one_stays(self):
        key = self.put()
        for name, photo in (
            ("bytes", PLAIN + bytes(MAX_PHOTO_BYTES + 1 - len(PLAIN))),
            ("width", PLAIN.replace(frame(), frame(width=MAX_PHOTO_SIDE + 1))),
            ("height", PLAIN.replace(frame(), frame(height=MAX_PHOTO_SIDE + 1))),
            ("no JPEG", b"GIF89a"),
        ):
            with self.subTest(name), self.assertRaises(PhotoRefused):
                self.photos.put(self.pan, photo)
        self.assertEqual(self.pan.photo_key, key)

        at_the_limit = PLAIN.replace(frame(), frame(MAX_PHOTO_SIDE, MAX_PHOTO_SIDE))
        self.photos.put(self.pan, at_the_limit + bytes(MAX_PHOTO_BYTES - len(at_the_limit)))

    def test_a_photo_is_no_profile_picture(self):
        self.put()

        self.assertIsNone(self.ana.picture_key)
        self.assertEqual(ProfilePictureHistoryRepository().by_user_id(self.ana.id), [])
        self.assertIsNone(ProfilePictures().file(self.pan.photo_key or ""))

    def test_a_fresh_pan_reads_its_photos_address_without_its_bytes(self):
        key = self.put()
        db.session.expunge_all()

        with self.recorded_statements() as statements:
            self.assertEqual([pan.photo_key for pan in db.session.scalars(select(Pan))], [key])

        self.assertEqual([s for s in statements if "pan_photo.content" in s], [])
