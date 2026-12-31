# Keep unchecked ingredients from whoever avoids an allergen

- Status: accepted; narrows the last consequence of
  [0001](0001-diet-is-the-one-translation-between-categories-and-diets.md); what counts as a check, a refill and who
  hears of checks narrowed by [0034](0034-take-what-the-form-says-for-a-check.md)
- Date: 2026-12-23

## Context

An allergen flag that was off could mean "contains none" or "nobody looked", and rolls took it for the
first. Most ingredients are typed in quickly or come out of a chatbot by import, so "nobody looked"
was the common case, and someone with an allergy got it on their plate. A hand-picked pan ignored the
diet altogether, and a pan swap handed anyone anyone else's pan.

## Decision

- An ingredient carries one flag, `allergens_checked`: someone read the list of ingredients, or
  knows what the ingredient is where there is no package, and marked everything it contains or may contain
  of the allergens the app knows (`SUBSTANCES` in `diet.py`: histamine, fructose, lactose, gluten, nuts, egg,
  shellfish). Labels need not declare histamine and fructose, so the interface says to mark them when unsure.
  Whoever avoids at least one allergen gets only checked ingredients without it. Whoever avoids none
  notices nothing.
- `Diet` stays the only place with the rule: `allows` and `ingredient_filter`, `awaits_check` and
  `awaits_check_filter` for what only lacks the check. `test_diet_sql.py` compares both languages over
  every combination of flags.
- Another name, another allergen or a refill voids the check (`settle_check`), whichever endpoint
  changes it. Anyone signed in may check an ingredient; there is no way to check several at once.
- A check names the `label_version` whoever checks has in front of them (a new ingredient states every
  allergen instead). Without that it is refused (400), and once another version is stored nothing changes (409
  `ingredient_changed`). The interface then adds at once, without a check, the allergens the user had tapped and the
  ingredient lacks (`ingredientCatalog.update`), which voids the other person's check like any added allergen: a
  warning must not wait for another tap. If the ingredient has another name by now, the tap may be about something
  else, so nothing is added and the interface says so. Either way it shows the ingredient as it is, with the
  user's taps on top, and asks for a new check. Every other edit sends only what the user changed.
- The version is one column, `label_since`, with `allergens_checked`: the time from which name, allergens and
  package are these ones. A rename, another allergen, a refill or a check taken back moves it. As a time it also
  says whether a pan was rolled before its ingredient became another product, and tells a new ingredient
  from a deleted one whose id SQLite reused. Only the ingredients from before the migration share one, older
  than any pan. It is in UTC, since an hour that comes twice in autumn would let an old pan pass for a new one.
- A file never checks anything. An import can add an allergen to an ingredient, never take one away
  (`settle_import`): files go through chatbots, and an old export doesn't know the newer allergens.
- Allergens are safety, the category is taste. A hand-picked pan may still override the category but
  is refused with an allergen its eater avoids or something unchecked for them. A pan swap needs both
  pans to suit the other's whole diet, since nobody chose it. A pan is swapped once, since its next partner
  would get what its holder got, and never to someone who avoids an allergen
  after the label of something in it changed.
- The diet comes with the request that creates an account, so there is no moment in which a new user counts as
  tolerating everything they said they avoid.
- After the migration nothing is checked and everyone tolerates the three new allergens, since nobody
  has said otherwise. The "contains" flags stay: someone ticked those. The app tells every account from
  before, once (`allergen_notice_due` on the user), until they close the notice or save a changed diet below it.
- The interface says what someone checked, never that a pan is safe or free of something. Rolled
  cheese, preparation types and traces on the grill are outside what the app knows, and `diet.allergenNote` says so.

Rejected:

- Naming the allergens and the name instead of a version: a refill leaves both as they were, and so does someone
  else's check.
- Three states per allergen: seven answers where the table gives one, and a half-checked ingredient is
  unusable to whoever avoids the rest anyway.
- Showing unchecked ingredients to someone with an allergy with a warning: a slot machine that hands
  out a plate and a warning is read as a plate.

## Consequences

- An eighth allergen must void every check in its migration: nobody looked for it. The same migration sets
  `allergen_notice_due` for every user again, and the notice's text names the new one beside these three, for
  whoever hasn't opened the app since.
- With nothing checked, someone who avoids an allergen can't roll. The roll says so (409
  `allergens_unchecked`) and the generate view counts what is left out and leads to the review.
- When two people edit one ingredient at once, no check covers a name, a package or a finding that whoever
  checked had not seen, and an allergen sent with a check counts at once,
  even with a refused one, until somebody who saw it takes it off. The exceptions are a rename in between and a
  request that fails; the interface says that the allergen is not entered.
- A check stays with its session's ingredient. The same name in another place of a party counts for
  nothing there.
- A session taken up again much later keeps its checks, though the packages on the table are new.
- Going back to an older release brings back the old reading: off means "contains none".
