from datetime import timedelta
from itertools import chain, repeat

from back.src.driver.clock import utc_now
from back.src.driver.database import db
from back.src.entity.display import Display
from back.src.interactor.displays import CODE_CHARACTERS, CODE_LENGTH, CODE_LIFE, DisplayError, Displays
from back.src.interactor.sessions import ClosedSessionError, Sessions
from back.src.repository.display_repository import DisplayRepository
from back.test.support import AppTest


class DisplaysTest(AppTest):
    def setUp(self) -> None:
        super().setUp()
        self.ana = self.make_user("ana")
        self.session = self.make_session("s1", creator=self.ana)

    def code(self, display: Display) -> str:
        assert display.code is not None
        return display.code

    def expire(self, display: Display) -> None:
        display.code_expires_at = utc_now()
        db.session.commit()

    def test_a_new_display_waits_for_five_minutes_with_a_code_nobody_misreads(self):
        display, token = Displays().open()

        assert display.code_expires_at is not None
        self.assertAlmostEqual(display.code_expires_at, utc_now() + timedelta(minutes=5), delta=timedelta(seconds=5))
        self.assertEqual(len(self.code(display)), CODE_LENGTH)
        self.assertLessEqual(set(self.code(display)), set(CODE_CHARACTERS))
        self.assertTrue(set(CODE_CHARACTERS).isdisjoint("0OQ1IL2Z5S6G8BUV"))
        self.assertIs(DisplayRepository().by_token(token), display)

    def test_a_code_is_taken_however_it_is_typed(self):
        for typed in ("ACDEFH", "acdefh", " acd efh ", "ACD-EFH"):
            with self.subTest(typed):
                # Only once: a code that was still taken would be drawn again for ever.
                display, _ = Displays(codes=iter(["ACDEFH"]).__next__).open()

                self.assertIs(Displays().pair(self.ana, self.session, typed), display)

                self.assertIs(display.session, self.session)

    def test_a_code_opens_one_screen_once(self):
        display, _ = Displays().open()
        code = self.code(display)
        Displays().pair(self.ana, self.session, code)

        self.assertEqual((display.code, display.code_expires_at), (None, None))
        with self.assertRaises(DisplayError):
            Displays().pair(self.ana, self.make_session("s2"), code)

        self.assertIs(display.session, self.session)

    def test_a_code_of_another_waiting_screen_is_not_given_out_again(self):
        first, _ = Displays(codes=lambda: "ACDEFH").open()
        codes = chain(repeat("ACDEFH", 3), ["JKMNPR"])

        second, _ = Displays(codes=lambda: next(codes)).open()

        self.assertEqual((first.code, second.code), ("ACDEFH", "JKMNPR"))

    def test_an_expired_code_is_gone_before_its_row_and_the_row_with_the_next_screen(self):
        late, token = Displays().open()
        code = self.code(late)
        paired, _ = Displays().open()
        Displays().pair(self.ana, self.session, self.code(paired))
        self.expire(late)

        self.assertIsNone(DisplayRepository().by_token(token))
        with self.assertRaises(DisplayError):
            Displays().pair(self.ana, self.session, code)

        waiting, _ = Displays().open()
        self.assertEqual({row.id for row in db.session.query(Display)}, {paired.id, waiting.id})

    def test_a_screen_that_begins_anew_takes_its_former_self_along(self):
        former, token = Displays().open()
        Displays().pair(self.ana, self.session, self.code(former))
        stays, _ = Displays().open()

        anew, _ = Displays().open(replaces=token)
        Displays().open(replaces="rcd_nobody has this")

        self.assertIsNone(DisplayRepository().by_token(token))
        self.assertLessEqual({stays.id, anew.id}, {row.id for row in db.session.query(Display)})
        self.assertEqual(DisplayRepository().of_session(self.session.id), [])

    def test_a_closed_session_pairs_no_screen(self):
        display, _ = Displays().open()
        Sessions().close(self.session, self.ana)

        with self.assertRaises(ClosedSessionError):
            Displays().pair(self.ana, self.session, self.code(display))

        self.assertIsNotNone(display.code)

    def test_a_screen_stays_paired_without_whoever_paired_it(self):
        ben = self.make_user("ben")
        display, token = Displays().open()
        Displays().pair(ben, self.session, self.code(display))
        db.session.commit()

        db.session.delete(ben)
        db.session.commit()

        self.assertIs(DisplayRepository().by_token(token), display)
        self.assertIsNone(display.paired_by)

    def test_a_deleted_session_takes_its_screens_along_and_no_others(self):
        other = self.make_session("s2", creator=self.ana)
        tokens = []
        for session in (self.session, other):
            display, token = Displays().open()
            Displays().pair(self.ana, session, self.code(display))
            tokens.append(token)

        Sessions().delete(self.session, self.ana)

        self.assertEqual([DisplayRepository().by_token(token) is None for token in tokens], [True, False])

    def test_the_codes_of_five_minutes_are_far_more_than_anybody_tries(self):
        # What ADR 0026 counts on.
        self.assertGreaterEqual(len(set(CODE_CHARACTERS)) ** CODE_LENGTH, 64_000_000)
        self.assertLessEqual(CODE_LIFE, timedelta(minutes=5))
