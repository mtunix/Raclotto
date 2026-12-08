from back.src.driver.database import db
from back.src.entity.party import Party, party_sessions
from back.src.entity.raclotto_session import RaclottoSession
from back.src.interactor.parties import Parties, PartyConflictError
from back.src.interactor.sessions import Sessions
from back.test.support import AppTest


class PartiesTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.kitchen = self.make_session("kitchen", creator=self.ana)
        self.garden = self.make_session("garden", creator=self.ana)
        self.attic = self.make_session("attic", creator=self.ana)
        self.parties = Parties()

    def stored(self, session: RaclottoSession) -> list[str] | None:
        """The names of the sessions in the stored party of `session`."""
        db.session.commit()
        db.session.expire_all()
        party = db.session.get_one(RaclottoSession, session.id).party
        return [member.name for member in party.sessions] if party is not None else None

    def parties_stored(self) -> int:
        return db.session.query(Party).count()

    def test_two_sessions_without_a_party_form_one(self):
        self.parties.link(self.kitchen, self.garden)

        self.assertEqual(self.stored(self.kitchen), ["kitchen", "garden"])
        self.assertEqual(self.stored(self.garden), ["kitchen", "garden"])

    def test_a_session_joins_the_party_of_the_other_either_way(self):
        self.parties.link(self.kitchen, self.garden)
        third = self.make_session("cellar", creator=self.ana)

        self.parties.link(self.attic, self.garden)
        self.parties.link(self.kitchen, third)

        self.assertEqual(self.stored(self.attic), ["kitchen", "garden", "attic", "cellar"])
        self.assertEqual(self.parties_stored(), 1)

    def test_linking_two_sessions_of_the_same_party_again_changes_nothing(self):
        self.parties.link(self.kitchen, self.garden)

        self.parties.link(self.garden, self.kitchen)

        self.assertEqual(self.stored(self.kitchen), ["kitchen", "garden"])
        self.assertEqual(self.parties_stored(), 1)

    def test_sessions_of_different_parties_are_refused(self):
        self.parties.link(self.kitchen, self.garden)
        cellar = self.make_session("cellar", creator=self.ana)
        self.parties.link(self.attic, cellar)

        with self.assertRaises(PartyConflictError):
            self.parties.link(self.kitchen, cellar)

        self.assertEqual(self.stored(self.kitchen), ["kitchen", "garden"])
        self.assertEqual(self.stored(cellar), ["attic", "cellar"])

    def test_a_session_is_not_linked_to_itself(self):
        with self.assertRaises(PartyConflictError):
            self.parties.link(self.kitchen, self.kitchen)

        self.assertIsNone(self.stored(self.kitchen))

    def test_a_closed_session_is_linked_and_stays(self):
        self.garden.active = False

        self.parties.link(self.kitchen, self.garden)

        self.assertEqual(self.stored(self.garden), ["kitchen", "garden"])

    def test_unlinking_leaves_the_rest_of_the_party(self):
        self.parties.link(self.kitchen, self.garden)
        self.parties.link(self.attic, self.kitchen)

        self.parties.unlink(self.garden)

        self.assertIsNone(self.stored(self.garden))
        self.assertEqual(self.stored(self.kitchen), ["kitchen", "attic"])

    def test_a_party_left_with_one_session_is_dissolved(self):
        self.parties.link(self.kitchen, self.garden)

        self.parties.unlink(self.kitchen)

        self.assertIsNone(self.kitchen.party)
        self.assertIsNone(self.garden.party)
        self.assertIsNone(self.stored(self.garden))
        self.assertEqual(self.parties_stored(), 0)
        self.assertEqual(db.session.query(party_sessions).count(), 0)

    def test_unlinking_a_session_outside_a_party_changes_nothing(self):
        self.parties.unlink(self.kitchen)

        self.assertIsNone(self.stored(self.kitchen))

    def test_deleting_a_session_takes_it_out_of_its_party(self):
        self.parties.link(self.kitchen, self.garden)
        self.parties.link(self.attic, self.kitchen)

        Sessions().delete(self.garden, self.ana)

        self.assertEqual(self.stored(self.kitchen), ["kitchen", "attic"])

    def test_deleting_one_of_two_sessions_dissolves_their_party(self):
        self.parties.link(self.kitchen, self.garden)

        Sessions().delete(self.garden, self.ana)

        self.assertIsNone(self.stored(self.kitchen))
        self.assertEqual(self.parties_stored(), 0)
