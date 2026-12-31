# Take what the form says for a check

- Status: accepted; narrows [0014](0014-keep-unchecked-ingredients-from-whoever-avoids-an-allergen.md). What becomes of
  the ingredients nobody has checked by now is still open
- Date: 2026-12-31

## Context

0014 asked for a confirmation beside the allergens of every ingredient, voided it with each refill, and offered the
whole table to go through what nobody had checked. Most tables have nobody with an allergy, and there it was a
question about nothing, asked again and again. People then confirm without reading, which helps nobody either. Whoever
types an ingredient in has the seven allergens in front of them and knows what they entered.

## Decision

- **The form counts as a check.** Adding an ingredient states every allergen and checks it. Tapping an allergen of a
  stored one on or off in the form checks it too, with the `label_version` in view: whoever does has all seven in view.
  Another name keeps the check of an ingredient that has one. One sentence in the form says that what is tapped and what
  isn't both count, and that whoever avoids an allergen relies on it.
- **Any other edit checks nothing.** Another name, spiciness, type, category or traits leave an ingredient that nobody has
  checked unchecked, and so does the allergen egg that only the trait egg entered (0016), also when the trait is
  taken away again: only a tap on the allergen counts, not a difference. Whoever avoids an allergen reads in the form
  that nobody has checked it, and how to settle that.
- **What protects somebody else's change stays.** A check of another version is refused, the allergens tapped are added
  at once, and the form shows the ingredient as it is now. Saving that checks it, also if nothing is left to change. An
  allergen taken off comes back on when it is still stored, and that tap no longer counts. For a moment after such a
  change the form can't be saved, as the review can't be confirmed.
- **A refill keeps the check,** and checks nothing. It still moves `label_since`, since it may be another package: a pan
  from before isn't handed to whoever avoids an allergen, and a check read before is refused.
- **Only whoever avoids an allergen hears of checks** (`avoidsAllergen` in `model/diet.ts`, for the signed-in user): the
  tag, the group and the review in the kitchen, and what the starter list, the list of names, the import and copying a
  pan say about it. That only hides words; what somebody may eat the backend says, as before. The rules page tells
  everybody that unchecked ingredients stay out: it explains the game and asks nobody for anything.
- **Whoever rolls a round is the exception.** When a member gets no pan for want of a check, the host hears so and can
  review the ingredients right there, whatever they eat themself: a seated guest has no phone to do it with (0018).
- **What nobody typed into the form arrives unchecked:** the starter list, a list of names, an import. `Diet` is
  unchanged, and no ingredient that is stored unchecked becomes checked by this decision.

Rejected:

- Counting everything as checked: of the starter list and of a list of names nobody has said which allergens are in
  there, and off would mean "contains none" again.
- Letting every edit check: somebody who corrects the spiciness hasn't looked at the allergens.
- Letting a corrected name check: an ingredient from before nuts, egg and shellfish were known never had them asked, and
  one from the starter list has only what the app suggested (0031). A typo says nothing about either.
- Letting the backend take any allergen it is sent for a check: a warning added in the review is no word about the other six.

## Consequences

- A check says less than before: somebody entered the ingredient and could see the seven allergens. Whoever forgets one
  is no longer asked, and the ingredient goes to whoever avoids it.
- An unchecked ingredient whose allergens are right as they are can't be checked in the form, only in the review, which
  only whoever avoids an allergen or rolls a round is offered.
- After a refill with another brand the old check counts until somebody edits the ingredient.
- At a table where nobody avoids an allergen the starter list stays unchecked. Somebody with an allergy who joins later
  has to review it before they can roll.
- The host of a round hears of a missing check only when a member gets no pan. For a seated guest who gets one from the
  few checked ingredients nobody is told that the rest stays out.
- The form can't take a check back any more. The API still can.
