from back.src.entity.ingredient import IngredientType
from back.src.interactor.diet import Diet
from back.src.interactor.drawable import Drawable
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

    def test_a_diet_draws_only_what_it_allows(self):
        self.make_ingredient(self.session, "Potato")
        self.make_ingredient(self.session, "Bacon", meat=True)
        self.make_ingredient(self.session, "Bread", gluten=True)

        self.assertEqual(self.names(FILL, VEGETARIAN), ["Potato", "Bread"])
        self.assertEqual(self.names(FILL, OMNIVORE), ["Potato", "Bacon", "Bread"])
        self.assertEqual(self.names(FILL, Diet(gluten=False)), ["Potato"])

    def test_counts_are_what_a_diet_may_draw_and_what_anyone_may(self):
        self.make_ingredient(self.session, "Potato")
        self.make_ingredient(self.session, "Bacon", meat=True)
        self.make_ingredient(self.session, "")
        self.make_ingredient(self.session, "Aioli", SAUCE, vegetarian=True)

        self.assertEqual(self.pool.counts(VEGETARIAN), {FILL: (1, 2), SAUCE: (1, 1)})
        self.assertEqual(Drawable(self.make_session("empty")).counts(VEGETARIAN), {})
