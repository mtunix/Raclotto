import unittest
from collections.abc import Collection
from itertools import product
from typing import Any, get_type_hints

from back.src.entity.display import Display
from back.src.entity.pan import Pan
from back.src.entity.party import Party
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.permissions import Forbidden, Permissions
from back.src.repository.session_repository import SessionRepository

ANA = User(id=1, name="ana", is_admin=True)
BEN = User(id=2, name="ben", is_admin=False)
CLEO = User(id=3, name="cleo", is_admin=True)
DAN = User(id=4, name="dan", is_admin=False)


class Memberships(SessionRepository):
    """Stored nowhere: the user is in these sessions, a co-host of some, and in no other."""

    def __init__(self, member_of: Collection[RaclottoSession] = (), co_host_of: Collection[RaclottoSession] = ()):
        super().__init__()
        self.asked = 0
        self._stored = {
            **dict.fromkeys((session.id for session in member_of), False),
            **dict.fromkeys((session.id for session in co_host_of), True),
        }

    def memberships_of(self, user_id: int) -> dict[int, bool]:
        self.asked += 1
        return self._stored


def permissions_of(user: User, co_host_of: Collection[RaclottoSession] = ()) -> Permissions:
    return Permissions(user, Memberships(co_host_of=co_host_of))


class CoHostTest(unittest.TestCase):
    def setUp(self) -> None:
        self.session = RaclottoSession(id=1, created_by_user_id=BEN.id)
        self.other = RaclottoSession(id=2, created_by_user_id=BEN.id)
        self.dan = permissions_of(DAN, co_host_of=[self.session])

    def test_a_co_host_does_all_that_managing_the_session_covers(self):
        pan = Pan(user_id=BEN.id, session=self.session)

        for check in (self.dan.manage_session, self.dan.roll_round, self.dan.run_bingo, self.dan.seat_guest):
            check(self.session)
        self.dan.manage_party(Party(sessions=[self.session]))
        self.dan.remove_photo(pan)
        self.assertTrue(self.dan.may_change_guest(User(id=5, seated=True, sessions=[self.other, self.session])))
        self.assertTrue(self.dan.may_share_join_link(self.session))

    def test_and_nothing_in_another_one(self):
        for check in (self.dan.manage_session, self.dan.roll_round, self.dan.run_bingo, self.dan.seat_guest):
            with self.assertRaises(Forbidden):
                check(self.other)
        self.assertFalse(self.dan.may_link_sessions(self.session, self.other))
        self.assertFalse(self.dan.may_manage_party(Party(sessions=[self.session, self.other])))
        self.assertFalse(self.dan.may_change_guest(User(id=5, seated=True, sessions=[self.other])))
        self.assertFalse(self.dan.may_share_join_link(self.other))

    def test_a_co_host_neither_deletes_the_session_nor_chooses_co_hosts(self):
        with self.assertRaises(Forbidden):
            self.dan.delete_session(self.session)
        with self.assertRaises(Forbidden):
            self.dan.appoint_co_hosts(self.session)
        with self.assertRaises(Forbidden):
            self.dan.dismiss_co_host(self.session, User(id=6))

    def test_a_co_host_steps_down(self):
        self.dan.dismiss_co_host(self.session, DAN)

    def test_its_creator_and_an_admin_do_both(self):
        for user in (BEN, ANA):
            permissions = permissions_of(user)
            permissions.delete_session(self.session)
            permissions.appoint_co_hosts(self.session)
            permissions.dismiss_co_host(self.session, DAN)

    def test_a_member_who_is_no_co_host_manages_nothing(self):
        member = Permissions(DAN, Memberships(member_of=[self.session]))

        self.assertFalse(member.may_manage_session(self.session))
        self.assertTrue(member.may_share_join_link(self.session))

    def test_any_number_of_sessions_takes_one_question(self):
        memberships = Memberships(member_of=[self.session])
        member = Permissions(DAN, memberships)

        for session in (self.session, self.other) * 3:
            member.may_manage_session(session)
            member.may_share_join_link(session)

        self.assertEqual(memberships.asked, 1)


class DisplayTest(unittest.TestCase):
    """A paired screen is nobody, also with a user's number, and where a session or a pan belongs to nobody."""

    def test_it_may_do_nothing_and_nobodys_memberships_are_looked_up(self):
        owned, orphan = (RaclottoSession(id=n, created_by_user_id=by) for n, by in ((1, BEN.id), (2, None)))
        memberships = Memberships(co_host_of=[owned, orphan])
        screen = Permissions(Display(id=BEN.id, session_id=owned.id, paired_by=BEN), memberships)
        guest = User(id=5, seated=True, sessions=[owned, orphan])
        arguments: dict[type, list[Any]] = {
            RaclottoSession: [owned, orphan],
            User: [BEN, guest],
            Party: [Party(sessions=[owned, orphan])],
            Pan: [Pan(user_id=by, session=session) for session, by in ((owned, BEN.id), (orphan, None))],
        }

        names = [name for name in vars(Permissions) if name.startswith("may_") and name != "may_share_join_link"]
        self.assertGreater(len(names), 15)
        for name in names:
            check = getattr(screen, name)
            for given in product(
                *(arguments[hint] for argument, hint in get_type_hints(check).items() if argument != "return")
            ):
                with self.subTest(name):
                    self.assertFalse(check(*given))
        self.assertEqual(memberships.asked, 0)

    def test_it_shows_the_join_code_of_its_session_only(self):
        screen = Permissions(Display(id=1, session_id=1))

        self.assertTrue(screen.may_share_join_link(RaclottoSession(id=1)))
        self.assertFalse(screen.may_share_join_link(RaclottoSession(id=2)))


class PermissionsTest(unittest.TestCase):
    def test_a_session_is_its_creators_and_any_admins(self):
        own = RaclottoSession(created_by_user_id=BEN.id)
        orphan = RaclottoSession(created_by_user_id=None)

        self.assertTrue(permissions_of(BEN).may_manage_session(own))
        self.assertTrue(permissions_of(ANA).may_manage_session(own))
        self.assertFalse(permissions_of(BEN).may_manage_session(orphan))
        self.assertTrue(permissions_of(ANA).may_manage_session(orphan))

    def test_only_whoever_manages_a_session_rolls_for_its_members_seats_guests_and_runs_bingo(self):
        session = RaclottoSession(created_by_user_id=BEN.id)
        member = User(id=4, is_admin=False)

        for host in (BEN, ANA):
            permissions_of(host).roll_round(session)
            permissions_of(host).seat_guest(session)
            permissions_of(host).run_bingo(session)
        permissions = permissions_of(member)
        for check in (permissions.roll_round, permissions.seat_guest, permissions.run_bingo):
            with self.assertRaises(Forbidden):
                check(session)

    def test_a_seated_guests_diet_is_for_whoever_manages_one_of_their_sessions(self):
        mine, other = RaclottoSession(created_by_user_id=BEN.id), RaclottoSession(created_by_user_id=9)
        for seated, sessions, may in (
            (True, [other, mine], True),
            (True, [other], False),
            (True, [], False),
            (False, [mine], False),
        ):
            guest = User(id=5, seated=seated, sessions=sessions)
            self.assertEqual(permissions_of(BEN).may_change_guest(guest), may)
            self.assertEqual(permissions_of(ANA).may_change_guest(guest), seated and bool(sessions))

    def test_linking_two_sessions_takes_managing_both(self):
        bens = RaclottoSession(created_by_user_id=BEN.id)
        bens_other = RaclottoSession(created_by_user_id=BEN.id)
        cleos = RaclottoSession(created_by_user_id=CLEO.id)

        self.assertTrue(permissions_of(BEN).may_link_sessions(bens, bens_other))
        self.assertFalse(permissions_of(BEN).may_link_sessions(bens, cleos))
        self.assertFalse(permissions_of(BEN).may_link_sessions(cleos, bens))
        self.assertTrue(permissions_of(ANA).may_link_sessions(bens, cleos))
        with self.assertRaises(Forbidden):
            permissions_of(BEN).link_sessions(bens, cleos)

    def test_a_partys_shared_events_take_managing_every_session_in_it(self):
        party = Party(sessions=[RaclottoSession(created_by_user_id=BEN.id), RaclottoSession(created_by_user_id=BEN.id)])
        mixed = Party(
            sessions=[RaclottoSession(created_by_user_id=BEN.id), RaclottoSession(created_by_user_id=CLEO.id)]
        )

        self.assertTrue(permissions_of(BEN).may_manage_party(party))
        self.assertFalse(permissions_of(BEN).may_manage_party(mixed))
        self.assertTrue(permissions_of(ANA).may_manage_party(mixed))
        with self.assertRaises(Forbidden):
            permissions_of(BEN).manage_party(mixed)

    def test_a_pan_is_its_authors_to_rename_and_any_admins(self):
        pan = Pan(user_id=BEN.id)

        self.assertTrue(permissions_of(BEN).may_rename_pan(pan))
        self.assertTrue(permissions_of(ANA).may_rename_pan(pan))
        self.assertFalse(permissions_of(User(id=4, is_admin=False)).may_rename_pan(pan))

    def test_only_its_author_deletes_a_pan_not_even_an_admin(self):
        pan = Pan(user_id=BEN.id)

        self.assertTrue(permissions_of(BEN).may_delete_pan(pan))
        self.assertFalse(permissions_of(ANA).may_delete_pan(pan))
        self.assertFalse(permissions_of(User(id=4, is_admin=False)).may_delete_pan(pan))
        with self.assertRaises(Forbidden):
            permissions_of(ANA).delete_pan(pan)
        permissions_of(BEN).delete_pan(pan)

    def test_only_its_author_photographs_a_pan_but_whoever_manages_its_session_removes_the_photo(self):
        author, someone = User(id=4, is_admin=False), User(id=5, is_admin=False)
        pan = Pan(user_id=author.id, session=RaclottoSession(created_by_user_id=BEN.id))

        for user, photographs, removes in (
            (author, True, True),
            (BEN, False, True),
            (ANA, False, True),
            (someone, False, False),
        ):
            with self.subTest(user=user.id):
                self.assertEqual(permissions_of(user).may_photograph_pan(pan), photographs)
                self.assertEqual(permissions_of(user).may_remove_photo(pan), removes)
        with self.assertRaises(Forbidden):
            permissions_of(ANA).photograph_pan(pan)
        with self.assertRaises(Forbidden):
            permissions_of(someone).remove_photo(pan)

    def test_only_admins_see_and_change_admin_rights(self):
        self.assertTrue(permissions_of(ANA).may_manage_admins())
        self.assertFalse(permissions_of(BEN).may_manage_admins())
        self.assertTrue(permissions_of(ANA).may_change_admin(BEN))
        self.assertTrue(permissions_of(ANA).may_change_admin(CLEO))
        self.assertFalse(permissions_of(BEN).may_change_admin(ANA))
        self.assertFalse(permissions_of(BEN).may_change_admin(BEN))

    def test_an_admin_never_changes_their_own_admin(self):
        self.assertFalse(permissions_of(ANA).may_change_admin(ANA))
        with self.assertRaises(Forbidden):
            permissions_of(ANA).change_admin(ANA)

    def test_a_guest_generates_no_pictures_until_they_keep_their_account(self):
        guest = User(id=4, name="gus", is_admin=False, password=None)

        self.assertFalse(permissions_of(guest).may_generate_picture())
        with self.assertRaises(Forbidden):
            permissions_of(guest).generate_picture()
        for user in (User(id=5, name="dan", is_admin=False, password="x"), User(id=6, is_admin=True, password="x")):
            self.assertTrue(permissions_of(user).may_generate_picture())
            permissions_of(user).generate_picture()

    def test_the_checks_raise_what_the_answers_refuse(self):
        with self.assertRaises(Forbidden):
            permissions_of(BEN).manage_admins()
        with self.assertRaises(Forbidden):
            permissions_of(BEN).change_admin(CLEO)
        with self.assertRaises(Forbidden):
            permissions_of(BEN).change_global()
        permissions_of(ANA).manage_admins()
        permissions_of(ANA).change_admin(BEN)
        permissions_of(ANA).change_global()
