from back.src.entity.ingredient import IngredientType
from back.src.interactor.diet import Diet
from back.src.interactor.drawable import Counts, Drawable
from back.test.support import AppTest

FILL, SAUCE = IngredientType.FILL, IngredientType.SAUCE
VEGETARIAN = Diet()
OMNIVORE = Diet(meat=True)


class TestDrawable(AppTest):
    def setUp(self):
        super().setUp()
        self.session = self.make_session("s1")
        self.pool = Drawable(self.session)

    def names(self, kind, diet=None):
        return [i.name for i in self.pool.of_type(kind, diet)]

    def test_only_available_named_ingredients_of_the_session_and_type_are_drawable(self):
        self.make_ingredient(self.session, "Potato")
        self.make_ingredient(self.session, "Aioli", SAUCE, vegetarian=True)
        gone = self.make_ingredient(self.session, "Gone")
        gone.available = False
        self.make_ingredient(self.session, "")
        self.make_ingredient(self.make_session("s2"), "Leek")

        self.assertEqual(self.names(FILL), ["Potato"])
        self.assertEqual(self.names(SAUCE), ["Aioli"])

    def test_by_ids_returns_the_drawable_ones_among_them(self):
        potato = self.make_ingredient(self.session, "Potato")
        onion = self.make_ingredient(self.session, "Onion")
        aioli = self.make_ingredient(self.session, "Aioli", SAUCE, vegetarian=True)
        gone = self.make_ingredient(self.session, "Gone")
        gone.available = False
        unnamed = self.make_ingredient(self.session, "")
        leek = self.make_ingredient(self.make_session("s2"), "Leek")
        ids = [onion.id, aioli.id, gone.id, unnamed.id, leek.id, potato.id, 9999]

        self.assertEqual(self.pool.by_ids(ids), [potato, onion, aioli])
        self.assertEqual(self.pool.by_ids(ids, FILL), [potato, onion])
        self.assertEqual(self.pool.by_ids([aioli.id], FILL), [])
        self.assertEqual(self.pool.by_ids([]), [])

    def test_a_diet_draws_only_what_it_allows(self):
        self.make_ingredient(self.session, "Potato", allergens_checked=True)
        self.make_ingredient(self.session, "Bacon", meat=True)
        self.make_ingredient(self.session, "Bread", gluten=True, allergens_checked=True)
        self.make_ingredient(self.session, "Leek")

        self.assertEqual(self.names(FILL, VEGETARIAN), ["Potato", "Bread", "Leek"])
        self.assertEqual(self.names(FILL, OMNIVORE), ["Potato", "Bacon", "Bread", "Leek"])
        self.assertEqual(self.names(FILL, Diet(gluten=False)), ["Potato"])

    def test_counts_are_what_a_diet_may_draw_and_what_anyone_may(self):
        self.make_ingredient(self.session, "Potato")
        self.make_ingredient(self.session, "Bacon", meat=True)
        self.make_ingredient(self.session, "")
        self.make_ingredient(self.session, "Aioli", SAUCE, vegetarian=True)

        self.assertEqual(self.pool.counts(VEGETARIAN), {FILL: Counts(1, 2), SAUCE: Counts(1, 1)})
        self.assertEqual(Drawable(self.make_session("empty")).counts(VEGETARIAN), {})

    def test_counts_say_what_only_the_missing_check_keeps_from_a_diet(self):
        self.make_ingredient(self.session, "Potato", allergens_checked=True)
        self.make_ingredient(self.session, "Leek")
        self.make_ingredient(self.session, "Corn", egg=True)
        self.make_ingredient(self.session, "Bacon", meat=True)
        self.make_ingredient(self.session, "Walnut", nuts=True)
        self.make_ingredient(self.session, "Aioli", SAUCE, vegetarian=True)
        self.make_ingredient(self.session, "Leftover").available = False

        self.assertEqual(self.pool.counts(Diet(nuts=False)), {FILL: Counts(1, 5, 2), SAUCE: Counts(0, 1, 1)})
        self.assertEqual(self.pool.counts(OMNIVORE), {FILL: Counts(5, 5), SAUCE: Counts(1, 1)})
