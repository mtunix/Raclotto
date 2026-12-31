import unittest

from back.src.entity.pan import Pan
from back.src.entity.party import Party
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.permissions import Forbidden, Permissions

ANA = User(id=1, name="ana", is_admin=True)
BEN = User(id=2, name="ben", is_admin=False)
CLEO = User(id=3, name="cleo", is_admin=True)


class PermissionsTest(unittest.TestCase):
    def test_a_session_is_its_creators_and_any_admins(self):
        own = RaclottoSession(created_by_user_id=BEN.id)
        orphan = RaclottoSession(created_by_user_id=None)

        self.assertTrue(Permissions(BEN).may_manage_session(own))
        self.assertTrue(Permissions(ANA).may_manage_session(own))
        self.assertFalse(Permissions(BEN).may_manage_session(orphan))
        self.assertTrue(Permissions(ANA).may_manage_session(orphan))

    def test_only_whoever_manages_a_session_rolls_for_its_members_seats_guests_and_runs_bingo(self):
        session = RaclottoSession(created_by_user_id=BEN.id)
        member = User(id=4, is_admin=False)

        for host in (BEN, ANA):
            Permissions(host).roll_round(session)
            Permissions(host).seat_guest(session)
            Permissions(host).run_bingo(session)
        permissions = Permissions(member)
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
            self.assertEqual(Permissions(BEN).may_change_guest(guest), may)
            self.assertEqual(Permissions(ANA).may_change_guest(guest), seated and bool(sessions))

    def test_linking_two_sessions_takes_managing_both(self):
        bens = RaclottoSession(created_by_user_id=BEN.id)
        bens_other = RaclottoSession(created_by_user_id=BEN.id)
        cleos = RaclottoSession(created_by_user_id=CLEO.id)

        self.assertTrue(Permissions(BEN).may_link_sessions(bens, bens_other))
        self.assertFalse(Permissions(BEN).may_link_sessions(bens, cleos))
        self.assertFalse(Permissions(BEN).may_link_sessions(cleos, bens))
        self.assertTrue(Permissions(ANA).may_link_sessions(bens, cleos))
        with self.assertRaises(Forbidden):
            Permissions(BEN).link_sessions(bens, cleos)

    def test_a_partys_shared_events_take_managing_every_session_in_it(self):
        party = Party(sessions=[RaclottoSession(created_by_user_id=BEN.id), RaclottoSession(created_by_user_id=BEN.id)])
        mixed = Party(
            sessions=[RaclottoSession(created_by_user_id=BEN.id), RaclottoSession(created_by_user_id=CLEO.id)]
        )

        self.assertTrue(Permissions(BEN).may_manage_party(party))
        self.assertFalse(Permissions(BEN).may_manage_party(mixed))
        self.assertTrue(Permissions(ANA).may_manage_party(mixed))
        with self.assertRaises(Forbidden):
            Permissions(BEN).manage_party(mixed)

    def test_a_pan_is_its_authors_to_rename_and_any_admins(self):
        pan = Pan(user_id=BEN.id)

        self.assertTrue(Permissions(BEN).may_rename_pan(pan))
        self.assertTrue(Permissions(ANA).may_rename_pan(pan))
        self.assertFalse(Permissions(User(id=4, is_admin=False)).may_rename_pan(pan))

    def test_only_its_author_deletes_a_pan_not_even_an_admin(self):
        pan = Pan(user_id=BEN.id)

        self.assertTrue(Permissions(BEN).may_delete_pan(pan))
        self.assertFalse(Permissions(ANA).may_delete_pan(pan))
        self.assertFalse(Permissions(User(id=4, is_admin=False)).may_delete_pan(pan))
        with self.assertRaises(Forbidden):
            Permissions(ANA).delete_pan(pan)
        Permissions(BEN).delete_pan(pan)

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
                self.assertEqual(Permissions(user).may_photograph_pan(pan), photographs)
                self.assertEqual(Permissions(user).may_remove_photo(pan), removes)
        with self.assertRaises(Forbidden):
            Permissions(ANA).photograph_pan(pan)
        with self.assertRaises(Forbidden):
            Permissions(someone).remove_photo(pan)

    def test_only_admins_see_and_change_admin_rights(self):
        self.assertTrue(Permissions(ANA).may_manage_admins())
        self.assertFalse(Permissions(BEN).may_manage_admins())
        self.assertTrue(Permissions(ANA).may_change_admin(BEN))
        self.assertTrue(Permissions(ANA).may_change_admin(CLEO))
        self.assertFalse(Permissions(BEN).may_change_admin(ANA))
        self.assertFalse(Permissions(BEN).may_change_admin(BEN))

    def test_an_admin_never_changes_their_own_admin(self):
        self.assertFalse(Permissions(ANA).may_change_admin(ANA))
        with self.assertRaises(Forbidden):
            Permissions(ANA).change_admin(ANA)

    def test_a_guest_generates_no_pictures_until_they_keep_their_account(self):
        guest = User(id=4, name="gus", is_admin=False, password=None)

        self.assertFalse(Permissions(guest).may_generate_picture())
        with self.assertRaises(Forbidden):
            Permissions(guest).generate_picture()
        for user in (User(id=5, name="dan", is_admin=False, password="x"), User(id=6, is_admin=True, password="x")):
            self.assertTrue(Permissions(user).may_generate_picture())
            Permissions(user).generate_picture()

    def test_the_checks_raise_what_the_answers_refuse(self):
        with self.assertRaises(Forbidden):
            Permissions(BEN).manage_admins()
        with self.assertRaises(Forbidden):
            Permissions(BEN).change_admin(CLEO)
        with self.assertRaises(Forbidden):
            Permissions(BEN).change_global()
        Permissions(ANA).manage_admins()
        Permissions(ANA).change_admin(BEN)
        Permissions(ANA).change_global()
