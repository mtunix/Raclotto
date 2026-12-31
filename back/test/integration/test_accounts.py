import time
from datetime import datetime, timedelta
from unittest.mock import patch

from sqlalchemy import text

from back.src.auth.password import verify_password
from back.src.driver.database import db
from back.src.entity.invite_token import InviteToken
from back.src.entity.profile_picture_history import ProfilePictureHistory
from back.src.entity.user import User, user_sessions
from back.src.interactor import accounts
from back.src.interactor.accounts import LONGEST_SIGN_IN_NAME, AccountError, Accounts
from back.src.interactor.card_frames import FrameLocked
from back.src.interactor.clean_picture import CleanPicture, clean_picture
from back.src.interactor.diet import CATEGORIES, SUBSTANCES, Diet
from back.src.interactor.profile_pictures import ProfilePictures
from back.src.interactor.sessions import ClosedSessionError
from back.src.repository.level_repository import LevelRepository
from back.test.pictures import PICTURE, data_url, png
from back.test.support import AppTest


class AccountsTest(AppTest):
    def setUp(self):
        super().setUp()
        self.accounts = Accounts()
        self.levels = LevelRepository().all_ordered()
        self.ana = self.accounts.create_user("ana", "ana@example.com", "correct horse")

    def refused(self, kind: AccountError.Kind, call, *args) -> None:
        with self.assertRaises(AccountError) as raised:
            call(*args)
        self.assertEqual(raised.exception.kind, kind)

    def users_named(self, name: str) -> int:
        return db.session.query(User).filter_by(name=name).count()

    def history(self, user: User) -> list[ProfilePictureHistory]:
        return db.session.query(ProfilePictureHistory).filter_by(user_id=user.id).all()


class SignInTest(AccountsTest):
    def test_by_name_or_email(self):
        self.assertEqual(self.accounts.sign_in("ana", "correct horse"), self.ana)
        self.assertEqual(self.accounts.sign_in("ana@example.com", "correct horse"), self.ana)

    def test_a_wrong_password_and_an_unknown_account_are_refused_alike(self):
        for name, password in (("ana", "wrong"), ("nobody", "correct horse")):
            with self.subTest(name=name):
                self.refused(AccountError.Kind.BAD_CREDENTIALS, self.accounts.sign_in, name, password)

    def test_an_unknown_account_takes_as_long_as_a_wrong_password(self):
        def fastest(name: str) -> float:
            timings = []
            for _ in range(3):
                start = time.perf_counter()
                self.refused(AccountError.Kind.BAD_CREDENTIALS, self.accounts.sign_in, name, "wrong")
                timings.append(time.perf_counter() - start)
            return min(timings)

        self.assertGreater(fastest("nobody"), fastest("ana") / 2)


class OldNamesTest(AccountsTest):
    """Names stored before names were cleaned, beside those that come in cleaned."""

    DIET = {**dict.fromkeys(CATEGORIES, False), **dict.fromkeys(SUBSTANCES, True), "vegan": True}

    def setUp(self):
        super().setUp()
        self.session = self.make_session("s1", creator=self.ana)

    def old(self, user: User, name: str) -> User:
        user.name = name
        db.session.commit()
        return user

    def test_their_owners_sign_in_with_what_they_always_typed(self):
        for old, today in (("ben ", "ben"), ("ju\u0308rgen", "j\u00fcrgen"), ("c\u200bleo", "cleo"), ("  ", "dan")):
            with self.subTest(name=ascii(old)):
                user = self.old(self.accounts.create_user(today, None, "correct horse"), old)
                self.assertEqual(self.accounts.sign_in(old, "correct horse"), user)

    def test_whatever_else_is_typed_around_a_name_or_an_email_signs_in(self):
        for typed in (" ana ", "ana\u200b", " ana@example.com"):
            with self.subTest(typed=ascii(typed)):
                self.assertEqual(self.accounts.sign_in(typed, "correct horse"), self.ana)
        self.refused(AccountError.Kind.BAD_CREDENTIALS, self.accounts.sign_in, " \u200b", "correct horse")

    def test_nobody_else_gets_a_name_that_looks_the_same(self):
        self.old(self.ana, "a\u200bna ")

        self.refused(AccountError.Kind.TAKEN, self.accounts.create_user, "ana", None, "pw-12345")
        self.refused(AccountError.Kind.TAKEN, self.accounts.join_as_guest, self.session.join_code, "ana", None)
        self.refused(AccountError.Kind.TAKEN, self.accounts.seat, self.ana, self.session, "ana", self.DIET)
        ben = self.accounts.create_user("ben", None, "pw-12345")
        self.refused(AccountError.Kind.TAKEN, self.accounts.update_profile, ben, {"name": "ana", "nuts": False})
        self.assertEqual((ben.name, ben.nuts), ("ben", True))

    def test_nor_an_email_that_would_sign_in_as_them(self):
        for email in ("ana ", "a\u200bna", "ana@example.com ", " ana@example.com"):
            with self.subTest(email=ascii(email)):
                self.refused(AccountError.Kind.TAKEN, self.accounts.create_user, "ben", email, "pw-12345")

    def test_an_email_is_stored_cleaned(self):
        ben = self.accounts.create_user("ben", " ben@example.com\u200b", "pw-12345")
        guest, _ = self.accounts.join_as_guest(self.session.join_code, "cleo", None)
        self.accounts.claim(guest, "pw-12345", "cleo@example.com ")
        dan = self.accounts.create_user("dan", " \u200b", "pw-12345")

        self.assertEqual((ben.email, guest.email, dan.email), ("ben@example.com", "cleo@example.com", None))

    def test_one_stored_as_it_was_typed_is_taken(self):
        self.ana.email = "ana@example.com "
        db.session.commit()
        guest, _ = self.accounts.join_as_guest(self.session.join_code, "cleo", None)

        for email in ("ana@example.com", "ana@example.com ", " ana@example.com"):
            with self.subTest(email):
                self.refused(AccountError.Kind.TAKEN, self.accounts.create_user, "ben", email, "pw-12345")
                self.refused(AccountError.Kind.TAKEN, self.accounts.claim, guest, "pw-12345", email)
        self.assertEqual(self.accounts.sign_in("ana@example.com ", "correct horse"), self.ana)

    def test_what_is_too_long_to_be_anybodys_is_not_cleaned(self):
        endless = "ana" + " " * LONGEST_SIGN_IN_NAME
        with patch.object(accounts, "clean_name", side_effect=AssertionError("cleaned")):
            self.refused(AccountError.Kind.BAD_CREDENTIALS, self.accounts.sign_in, endless, "correct horse")
        self.ana.name = endless
        db.session.commit()

        self.assertEqual(self.accounts.sign_in(endless, "correct horse"), self.ana)
        self.assertEqual(self.accounts.create_user("ben", "b" + endless, "pw-12345").email, "b" + endless)

    def test_their_owner_may_clean_it(self):
        self.old(self.ana, " ana")

        self.accounts.update_profile(self.ana, {"name": "ana"})

        self.assertEqual(self.ana.name, "ana")

    def test_whose_namesake_took_the_clean_name_still_changes_everything_else(self):
        self.old(self.ana, " ana")
        self.old(self.accounts.create_user("ben", None, "pw-12345"), "ana")

        self.accounts.update_profile(self.ana, {"name": " ana", "nuts": False})

        self.assertFalse(self.ana.nuts)
        self.refused(AccountError.Kind.TAKEN, self.accounts.update_profile, self.ana, {"name": "ana"})

    def test_a_guest_who_joins_again_by_their_id_is_the_same(self):
        code, join_id = self.session.join_code, "a-join-of-the-test"
        guest, _ = self.accounts.join_as_guest(code, "ben", None, {}, join_id)
        self.old(guest, "ben ")

        again, _ = self.accounts.join_as_guest(code, "ben", None, {"nuts": False}, join_id)

        self.assertEqual((again, guest.nuts), (guest, False))
        self.refused(AccountError.Kind.TAKEN, self.accounts.join_as_guest, code, "ben", None, {}, "another-id-of-it")

    def test_a_seated_guest_is_known_by_it(self):
        oma = self.old(self.accounts.seat(self.ana, self.session, "oma", self.DIET), "oma ")

        self.refused(AccountError.Kind.SEATED_BEFORE, self.accounts.seat, self.ana, self.session, "oma", self.DIET)
        again = self.accounts.seat(self.ana, self.session, "oma", {**self.DIET, "nuts": False}, same_person=True)

        self.assertEqual((again, oma.nuts), (oma, False))

    def test_of_two_seated_guests_who_look_the_same_each_manager_knows_their_own(self):
        ben, cleo = (self.accounts.create_user(name, None, "pw-12345") for name in ("ben", "cleo"))
        bens = self.old(self.accounts.seat(ben, self.make_session("s2", creator=ben), "oma", self.DIET), "oma ")
        anas = self.old(self.accounts.seat(self.ana, self.session, "opa", self.DIET), "oma\u200b")

        self.refused(AccountError.Kind.SEATED_BEFORE, self.accounts.seat, self.ana, self.session, "oma", self.DIET)
        again = self.accounts.seat(self.ana, self.session, "oma", {**self.DIET, "nuts": False}, True)

        self.assertEqual((again, anas.nuts, bens.nuts), (anas, False, True))
        cleos = self.make_session("s3", creator=cleo)
        self.refused(AccountError.Kind.TAKEN, self.accounts.seat, cleo, cleos, "oma", self.DIET, True)

    def test_of_two_of_ones_own_the_name_as_typed_goes_first(self):
        older = self.old(self.accounts.seat(self.ana, self.session, "opa", self.DIET), "oma ")
        exact = self.old(self.accounts.seat(self.ana, self.session, "omi", self.DIET), "oma")

        again = self.accounts.seat(self.ana, self.session, "oma", {**self.DIET, "nuts": False}, True)

        self.assertEqual((again, exact.nuts, older.nuts), (exact, False, True))


class InviteTest(AccountsTest):
    def test_an_invite_is_usable_until_it_expires(self):
        invite = self.accounts.invite(self.ana, valid_days=3)

        self.assertEqual((invite.created_by_user_id, invite.is_used, invite.used_at), (self.ana.id, False, None))
        self.assertTrue(invite.token)
        self.assertAlmostEqual(invite.expires_at, datetime.now() + timedelta(days=3), delta=timedelta(minutes=1))
        self.assertEqual(self.accounts.usable_invite(invite.token), invite)

    def test_a_used_or_expired_invite_is_spent_and_an_unknown_one_unknown(self):
        used = self.make_invite(self.ana, used=True)
        expired = self.make_invite(self.ana, expires_in_days=-1)

        self.refused(AccountError.Kind.SPENT_INVITE, self.accounts.usable_invite, used.token)
        self.refused(AccountError.Kind.SPENT_INVITE, self.accounts.usable_invite, expired.token)
        self.refused(AccountError.Kind.UNKNOWN_INVITE, self.accounts.usable_invite, "nope")


class RegisterTest(AccountsTest):
    def test_registering_uses_the_invite_and_starts_at_the_lowest_level(self):
        invite = self.make_invite(self.ana)

        ben = self.accounts.register(invite.token, "ben", "Ben@Example.com", "pw-12345", None)

        self.assertEqual(
            (ben.name, ben.email, ben.experience_points, ben.level_id, ben.is_admin),
            ("ben", "Ben@Example.com", 0, self.levels[0].id, False),
        )
        self.assertTrue(invite.is_used)
        self.assertIsNotNone(invite.used_at)
        self.assertEqual(self.accounts.sign_in("ben", "pw-12345"), ben)
        self.refused(
            AccountError.Kind.SPENT_INVITE, self.accounts.register, invite.token, "cleo", None, "pw-12345", None
        )

    def test_any_email_or_none_registers(self):
        without = self.accounts.register(self.make_invite(self.ana).token, "ben", None, "pw-12345", None)
        empty = self.accounts.register(self.make_invite(self.ana).token, "cleo", "", "pw-12345", None)
        other = self.accounts.register(self.make_invite(self.ana).token, "dan", "whoever@example.com", "pw-12345", None)

        self.assertEqual((without.email, empty.email, other.email), (None, None, "whoever@example.com"))

    def test_the_first_picture_is_the_one_generation_starts_from(self):
        ben = self.accounts.register(self.make_invite(self.ana).token, "ben", None, "pw-12345", PICTURE)
        other = data_url(png(colour=1))

        self.accounts.update_profile(ben, {"profile_picture": other})

        self.assertEqual(
            {(h.profile_picture, h.is_candidate) for h in self.history(ben)},
            {(PICTURE, True), (other, False)},
        )

    def test_without_a_picture_none_is_recorded(self):
        ben = self.accounts.register(self.make_invite(self.ana).token, "ben", None, "pw-12345", None)

        self.assertEqual(self.history(ben), [])

    def test_a_taken_name_or_email_leaves_the_invite_unused(self):
        invite = self.make_invite(self.ana)

        self.refused(
            AccountError.Kind.TAKEN, self.accounts.register, invite.token, "ben", "ana@example.com", "pw", None
        )
        self.refused(
            AccountError.Kind.TAKEN, self.accounts.register, invite.token, "ana", "ben@example.com", "pw", None
        )

        self.assertFalse(invite.is_used)
        self.assertEqual(self.users_named("ben"), 0)

    def test_an_unusable_invite_registers_no_one(self):
        for token in (self.make_invite(self.ana, used=True).token, self.make_invite(self.ana, -1).token, "nope"):
            with self.subTest(token=token), self.assertRaises(AccountError):
                self.accounts.register(token, "ben", None, "pw-12345", None)

        self.assertEqual(self.users_named("ben"), 0)


class GuestJoinTest(AccountsTest):
    def setUp(self):
        super().setUp()
        self.session = self.make_session("s1", creator=self.ana)

    def test_a_guest_is_a_member_without_password_or_email(self):
        ben, session = self.accounts.join_as_guest(self.session.join_code, "ben", PICTURE)

        self.assertEqual(session, self.session)
        self.assertEqual((ben.password, ben.email, ben.level_id), (None, None, self.levels[0].id))
        members = db.session.query(user_sessions.c.user_id).filter_by(session_id=self.session.id).all()
        self.assertIn((ben.id,), members)
        self.assertEqual([h.profile_picture for h in self.history(ben)], [PICTURE])

    def test_a_guest_cannot_sign_in_with_any_password(self):
        self.accounts.join_as_guest(self.session.join_code, "ben", None)

        for password in ("x", ""):
            with self.subTest(password=password):
                self.refused(AccountError.Kind.BAD_CREDENTIALS, self.accounts.sign_in, "ben", password)

    def test_a_closed_session_still_opens_but_takes_no_guests(self):
        self.session.active = False
        db.session.flush()

        self.assertEqual(self.accounts.joinable_session(self.session.join_code), self.session)
        with self.assertRaises(ClosedSessionError):
            self.accounts.join_as_guest(self.session.join_code, "ben", None)
        self.assertEqual(self.users_named("ben"), 0)

    def test_an_unknown_code_and_a_taken_name_are_refused(self):
        self.refused(AccountError.Kind.UNKNOWN_JOIN_CODE, self.accounts.joinable_session, "nope")
        self.refused(AccountError.Kind.UNKNOWN_JOIN_CODE, self.accounts.join_as_guest, "nope", "ben", None)
        self.refused(AccountError.Kind.TAKEN, self.accounts.join_as_guest, self.session.join_code, "ana", None)

        self.assertEqual(self.users_named("ben"), 0)


class SeatTest(AccountsTest):
    DIET = {**dict.fromkeys(CATEGORIES, False), **dict.fromkeys(SUBSTANCES, True), "meat": True, "nuts": False}

    def setUp(self):
        super().setUp()
        self.session = self.make_session("s1", creator=self.ana)

    def test_a_seated_guest_is_a_member_with_the_diet_and_the_hosts_language(self):
        self.ana.language = "en"

        oma = self.accounts.seat(self.ana, self.session, "oma", self.DIET)

        self.assertEqual(Diet.of(oma), Diet(meat=True, nuts=False))
        self.assertEqual((oma.language, oma.level_id), ("en", self.levels[0].id))
        self.assertIn(oma, self.session.members)
        # Whoever seated them has just said what they tolerate.
        self.assertFalse(oma.allergen_notice_due)

    def test_nobody_signs_in_as_a_seated_guest(self):
        oma = self.accounts.seat(self.ana, self.session, "oma", self.DIET)

        self.assertIsNone(oma.password)
        for password in ("x", ""):
            self.refused(AccountError.Kind.BAD_CREDENTIALS, self.accounts.sign_in, "oma", password)

    def seat(self, manager: User, name: str = "oma", session=None, **options) -> User:
        diet = {**self.DIET, **options.pop("diet", {})}
        # As at the start of a request.
        db.session.flush()
        db.session.expire_all()
        return self.accounts.seat(manager, session or self.session, name, diet, **options)

    def test_somebody_seated_before_is_only_touched_when_it_is_said_to_be_them(self):
        oma = self.seat(self.ana)

        self.refused(AccountError.Kind.SEATED_BEFORE, self.seat, self.ana)
        self.assertEqual(Diet.of(oma), Diet(meat=True, nuts=False))

        again = self.seat(self.ana, diet={"meat": False, "vegan": True, "nuts": True, "egg": False}, same_person=True)
        self.assertEqual((again, Diet.of(oma)), (oma, Diet(vegetarian=False, vegan=True, egg=False)))
        self.assertEqual((self.users_named("oma"), len(self.session.members)), (1, 1))

    def test_the_same_person_comes_again_to_another_session_of_the_same_manager(self):
        oma = self.seat(self.ana)
        oma.allergen_notice_due = True
        self.session.active = False
        tonight = self.make_session("s2", creator=self.ana)

        self.refused(AccountError.Kind.SEATED_BEFORE, self.seat, self.ana, "oma", tonight)
        self.assertEqual(self.seat(self.ana, session=tonight, same_person=True), oma)

        self.assertEqual(tonight.members, [oma])
        self.assertFalse(oma.allergen_notice_due)

    def test_nobody_else_is_reached_by_their_name(self):
        """Not somebody else's seated guest, not a guest with a phone, not an account, and it isn't said which."""
        ben = self.accounts.create_user("ben", None, "correct horse")
        elsewhere = self.make_session("s2", creator=ben)
        self.seat(ben, "hers", elsewhere)
        self.accounts.join_as_guest(self.session.join_code, "phone", None, {"nuts": False})
        self.accounts._sessions.join(ben, self.session)

        for name in ("hers", "phone", "ben", "ana"):
            person = db.session.query(User).filter_by(name=name).one()
            before = Diet.of(person)
            for same_person in (False, True):
                with self.subTest(name=name, same_person=same_person), self.assertRaises(AccountError) as raised:
                    self.seat(self.ana, name, diet={"nuts": True, "fish": True}, same_person=same_person)
                self.assertEqual(raised.exception.kind, AccountError.Kind.TAKEN)
                self.assertEqual(Diet.of(person), before)

    def test_an_admin_and_both_managers_of_somebody_at_two_tables_may_correct_them(self):
        ben = self.accounts.create_user("ben", None, "correct horse")
        admin = self.accounts.create_user("root", None, "correct horse", is_admin=True)
        elsewhere = self.make_session("s2", creator=ben)
        oma = self.seat(self.ana)

        self.seat(admin, session=elsewhere, same_person=True)

        for manager in (ben, self.ana, admin):
            self.assertEqual(self.seat(manager, session=elsewhere, same_person=True), oma)

    def assert_not_reached(self, manager: User, name: str) -> None:
        with self.assertRaises(AccountError) as raised:
            self.seat(manager, name, same_person=True)
        self.assertEqual(raised.exception.kind, AccountError.Kind.TAKEN)

    def test_a_co_host_corrects_whoever_is_seated_there_and_nobody_elsewhere(self):
        ben = self.accounts.create_user("ben", None, "correct horse")
        elsewhere = self.make_session("s2", creator=self.ana)
        oma, opa = self.seat(self.ana), self.seat(self.ana, "opa", elsewhere)
        self.accounts._sessions.join(ben, self.session)
        self.assert_not_reached(ben, "oma")

        self.accounts._sessions.appoint_co_host(ben, self.session)

        self.refused(AccountError.Kind.SEATED_BEFORE, self.seat, ben, "oma")
        self.assertEqual(self.seat(ben, "oma", diet={"egg": False}, same_person=True), oma)
        self.assertEqual(Diet.of(oma), Diet(meat=True, nuts=False, egg=False))
        self.assert_not_reached(ben, "opa")
        self.assertEqual(Diet.of(opa), Diet(meat=True, nuts=False))

        self.accounts._sessions.dismiss_co_host(ben, self.session)
        self.assert_not_reached(ben, "oma")

    def test_a_taken_name_and_a_closed_session_seat_no_one(self):
        self.refused(AccountError.Kind.TAKEN, self.accounts.seat, self.ana, self.session, "ana", self.DIET)
        self.session.active = False
        with self.assertRaises(ClosedSessionError):
            self.accounts.seat(self.ana, self.session, "oma", self.DIET)

        self.assertEqual(self.users_named("oma"), 0)


class ClaimTest(AccountsTest):
    def setUp(self):
        super().setUp()
        self.guest, _ = self.accounts.join_as_guest(self.make_session("s1", creator=self.ana).join_code, "ben", None)

    def test_a_claimed_guest_signs_in_with_name_or_email(self):
        self.accounts.claim(self.guest, "pw-12345", "ben@example.com")

        self.assertEqual(self.guest.email, "ben@example.com")
        for name in ("ben", "ben@example.com"):
            self.assertEqual(self.accounts.sign_in(name, "pw-12345"), self.guest)

    def test_a_claim_without_an_email_keeps_none(self):
        self.accounts.claim(self.guest, "pw-12345", "")

        self.assertIsNone(self.guest.email)
        self.assertEqual(self.accounts.sign_in("ben", "pw-12345"), self.guest)

    def test_an_email_that_is_anothers_name_is_taken_but_ones_own_name_is_not(self):
        self.refused(AccountError.Kind.TAKEN, self.accounts.claim, self.guest, "pw-12345", "ana")
        self.refused(AccountError.Kind.TAKEN, self.accounts.create_user, "cleo", "ana", "pw-12345")

        self.accounts.claim(self.guest, "pw-12345", "ben")

        self.assertEqual(self.accounts.sign_in("ben", "pw-12345"), self.guest)

    def test_a_name_or_an_email_stands_for_one_account_only(self):
        """Two would let one of them try the other's password and clear the login throttle with their own."""
        self.accounts.claim(self.guest, "pw-12345", None)
        self.guest.email = "ana"
        db.session.flush()
        self.assertEqual(self.accounts.sign_in("ana", "correct horse"), self.ana)
        self.refused(AccountError.Kind.BAD_CREDENTIALS, self.accounts.sign_in, "ana", "pw-12345")

        self.accounts.update_profile(self.guest, {"name": "ana@example.com"})
        self.assertEqual(self.accounts.sign_in("ana@example.com", "correct horse"), self.ana)
        self.refused(AccountError.Kind.BAD_CREDENTIALS, self.accounts.sign_in, "ana@example.com", "pw-12345")

    def test_only_a_guest_claims_and_only_with_a_free_email(self):
        self.refused(AccountError.Kind.TAKEN, self.accounts.claim, self.guest, "pw-12345", "ana@example.com")
        self.refused(AccountError.Kind.NOT_A_GUEST, self.accounts.claim, self.ana, "pw-12345", None)

        self.assertEqual((self.guest.password, self.guest.email), (None, None))
        self.assertTrue(verify_password("correct horse", self.ana.password))


class RevokeTest(AccountsTest):
    def setUp(self):
        super().setUp()
        self.ben = self.accounts.create_user("ben", None, "pw-12345")

    def stored(self) -> list[int]:
        return [i.id for i in db.session.query(InviteToken).order_by(InviteToken.id)]

    def test_the_creator_revokes_an_unused_invite(self):
        invite = self.make_invite(self.ana)
        kept = self.make_invite(self.ana)

        self.accounts.revoke(self.ana, invite.id)

        self.assertEqual(self.stored(), [kept.id])

    def test_someone_elses_and_unknown_invites_are_unknown_and_used_ones_stay(self):
        bens = self.make_invite(self.ben)
        used = self.make_invite(self.ana, used=True)

        self.refused(AccountError.Kind.UNKNOWN_INVITE, self.accounts.revoke, self.ana, bens.id)
        self.refused(AccountError.Kind.UNKNOWN_INVITE, self.accounts.revoke, self.ana, 999)
        self.refused(AccountError.Kind.USED_INVITE, self.accounts.revoke, self.ana, used.id)

        self.assertEqual(self.stored(), [bens.id, used.id])


class PictureBeforeTheLockTest(AppTest):
    def test_a_picture_is_cleaned_outside_a_transaction(self):
        """One holds the database's write lock (ADR 0007), and a picture may take half a second."""
        ana = self.make_user("ana")
        session = self.make_session("s1", creator=ana)
        invite = self.make_invite(ana).token
        in_transaction: list[bool] = []

        def clean(content: bytes) -> CleanPicture:
            in_transaction.append(db.session().in_transaction())
            return clean_picture(content)

        accounts = Accounts(pictures=ProfilePictures(clean=clean))
        code = session.join_code
        for change in (
            lambda: accounts.update_profile(ana, {"profile_picture": PICTURE}),
            lambda: accounts.register(invite, "ben", None, "pw-12345", PICTURE),
            lambda: accounts.join_as_guest(code, "gus", PICTURE),
        ):
            db.session.execute(text("SELECT 1"))
            change()

        self.assertEqual(in_transaction, [False] * 3)

    def test_an_invite_used_up_or_a_session_closed_while_the_picture_is_cleaned_lets_nobody_in(self):
        ana = self.make_user("ana")
        code = self.make_session("s1", creator=ana).join_code
        invite = self.make_invite(ana).token

        def meanwhile(change: str) -> Accounts:
            def clean(content: bytes) -> CleanPicture:
                db.session.execute(text(change))
                db.session.commit()
                return clean_picture(content)

            return Accounts(pictures=ProfilePictures(clean=clean))

        with self.assertRaises(AccountError) as raised:
            meanwhile("UPDATE invite_token SET is_used = 1").register(invite, "ben", None, "pw-12345", PICTURE)
        self.assertEqual(raised.exception.kind, AccountError.Kind.SPENT_INVITE)
        with self.assertRaises(ClosedSessionError):
            meanwhile("UPDATE session SET active = 0").join_as_guest(code, "gus", PICTURE)

        self.assertEqual([user.name for user in db.session.query(User)], ["ana"])


class UpdateProfileTest(AccountsTest):
    def test_given_fields_change_and_the_others_stay(self):
        self.accounts.update_profile(self.ana, {"name": "ana b", "color": "#123456", "border_effect": "none"})

        self.assertEqual(
            (self.ana.name, self.ana.color, self.ana.border_effect, self.ana.language, self.ana.email),
            ("ana b", "#123456", "none", "de", "ana@example.com"),
        )
        self.assertEqual(self.history(self.ana), [])

    def test_a_locked_frame_option_refuses_the_whole_change(self):
        with self.assertRaises(FrameLocked):
            self.accounts.update_profile(self.ana, {"name": "ana b", "border_effect": "glow"})

        self.assertEqual((self.ana.name, self.ana.border_effect), ("ana", "none"))

    def test_diet_is_normalized(self):
        cases = (
            ({"meat": True, "vegetarian": False, "vegan": False}, (True, True, True)),
            ({"meat": False, "vegetarian": True, "vegan": False}, (False, True, True)),
            ({"meat": False, "vegetarian": False, "vegan": False}, (False, True, True)),
            ({"meat": False, "vegetarian": False, "vegan": True}, (False, False, True)),
        )
        for diet, expected in cases:
            with self.subTest(diet=diet):
                self.accounts.update_profile(self.ana, diet)

                self.assertEqual((self.ana.meat, self.ana.vegetarian, self.ana.vegan), expected)

    def test_a_picture_is_set_and_removed_through_the_history(self):
        self.accounts.update_profile(self.ana, {"profile_picture": PICTURE})
        [shown] = self.history(self.ana)
        self.assertEqual((shown.profile_picture, self.ana.picture_key), (PICTURE, shown.key))

        self.accounts.update_profile(self.ana, {"profile_picture": None})

        self.assertIsNone(self.ana.picture_key)
        history = self.history(self.ana)
        self.assertEqual(sorted(h.profile_picture or "" for h in history), ["", PICTURE])
        self.assertEqual({h.level_id for h in history}, {self.levels[0].id})


class ChangePasswordTest(AccountsTest):
    def test_the_new_password_signs_in_and_the_token_version_moves_on(self):
        version = self.ana.token_version

        self.accounts.change_password(self.ana, "correct horse", "much-longer")

        self.assertEqual(self.ana.token_version, version + 1)
        self.assertEqual(self.accounts.sign_in("ana", "much-longer"), self.ana)
        self.refused(AccountError.Kind.BAD_CREDENTIALS, self.accounts.sign_in, "ana", "correct horse")

    def test_a_wrong_current_password_changes_nothing(self):
        password, version = self.ana.password, self.ana.token_version

        self.refused(AccountError.Kind.WRONG_PASSWORD, self.accounts.change_password, self.ana, "wrong", "much-longer")

        self.assertEqual((self.ana.password, self.ana.token_version), (password, version))

    def test_a_guest_has_no_password_to_change(self):
        guest, _ = self.accounts.join_as_guest(self.make_session("s1").join_code, "ben", None)

        self.refused(AccountError.Kind.WRONG_PASSWORD, self.accounts.change_password, guest, "", "much-longer")

        self.assertIsNone(guest.password)


class AdminTest(AccountsTest):
    def test_admin_is_granted_and_revoked(self):
        self.accounts.set_admin(self.ana, True)
        self.assertTrue(self.ana.is_admin)
        self.accounts.set_admin(self.ana, True)
        self.assertTrue(self.ana.is_admin)

        self.accounts.set_admin(self.ana, False)

        self.assertFalse(self.ana.is_admin)

    def test_the_seed_creates_an_admin_at_the_lowest_level(self):
        admin = self.accounts.create_user("admin", None, "pw-12345", is_admin=True)

        self.assertEqual((admin.is_admin, admin.level_id, admin.experience_points), (True, self.levels[0].id, 0))
        self.assertEqual(self.accounts.sign_in("admin", "pw-12345"), admin)
