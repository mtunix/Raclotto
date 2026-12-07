from back.src.interactor.accounts import Accounts
from back.src.interactor.permissions import Permissions
from back.src.interactor.sessions import Sessions
from back.test.support import AppTest


class JoinLinkTest(AppTest):
    """Membership lives in the database, so this rule is tested on it; the others in the unit test."""

    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.ben = self.make_user("ben")
        self.root = self.make_user("root", is_admin=True)
        self.session = Sessions().create(self.ana, "Friday")
        self.other = Sessions().create(self.ben, "Saturday")

    def test_its_creator_shares_a_sessions_join_link(self):
        self.assertTrue(Permissions(self.ana).may_share_join_link(self.session))

    def test_a_member_shares_it_once_they_joined(self):
        self.assertFalse(Permissions(self.ben).may_share_join_link(self.session))

        Sessions().join(self.ben, self.session)

        self.assertTrue(Permissions(self.ben).may_share_join_link(self.session))

    def test_an_admin_shares_any_sessions_join_link(self):
        self.assertTrue(Permissions(self.root).may_share_join_link(self.session))

    def test_a_guest_shares_their_own_sessions_join_link_only(self):
        guest, _ = Accounts().join_as_guest(self.other.join_code, "eve", None)

        self.assertTrue(Permissions(guest).may_share_join_link(self.other))
        self.assertFalse(Permissions(guest).may_share_join_link(self.session))
