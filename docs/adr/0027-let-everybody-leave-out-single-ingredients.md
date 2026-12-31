# Let everybody leave out single ingredients

- Status: accepted
- Date: 2026-12-31

## Context

Somebody hates olives. Until now they could only say what they eat and what they don't tolerate, so they either ate
around the olives or told the app of an allergy they don't have. The second is the worse one: the allergens are what
people with an allergy rely on ([0014](0014-keep-unchecked-ingredients-from-whoever-avoids-an-allergen.md)), and they
mean something only as long as nobody uses them for taste. And what somebody leaves out is their own business, as their
diet is.

## Decision

- **A user leaves out single ingredients,** each a row of user and ingredient (`user_left_out_ingredient`) that goes
  with either. Anyone signed in may, for the ingredients of any active session, and only for themselves.
- **`Diet` stays the one that decides** ([0001](0001-diet-is-the-one-translation-between-categories-and-diets.md)). It
  carries the ids, and `allows`, `awaits_check`, their SQL forms and `allows_from` say no to them. So rolls, rounds,
  counts, the ingredient of the hour, trades and the labels of a bingo follow without knowing of it.
- **It only ever takes an ingredient away.** What is about allergens (`tolerates`, `contains_avoided`,
  `avoided_among`) never looks at it: a hand-picked pan may have a left out ingredient, and whoever has one with a newly
  added allergen on the plate is warned like everybody else. The kitchen says beside the list, and when something is
  left out, that this is for taste and that allergies belong in the settings.
- **It belongs to the ingredient, so to one session.** Another session, also another place of the same party, has its own
  catalog, and there it counts for nothing. It stays through a rename, a refill and a changed diet.
- **Nobody else is told.** No answer about another user has it, no event or fact is reported, and a screen the whole
  table looks at says nothing of what the one signed in there may or wants to eat. Whoever rolls a round hears that
  somebody got no pan, as with any diet, not why.
- **An announced trade stands,** whatever one of the two leaves out afterwards. Otherwise everybody would see it vanish
  the moment they did. A new one isn't announced with it.
- **A roll with nothing left to draw says so** (`all_left_out`), but names a missing check first, which others can help
  with.

Rejected:

- By name, for every session: `Diet` has to answer in SQL too, where names can't be compared as the app does it, and
  names get edited and differ from table to table ("Olives", "Black olives"). A rename would silently put the olives back
  or take something else away.
- As one more flag beside the allergens: it would look like one, to people and in code.
- For seated guests, by whoever manages the session: they have no phone to say it, and the table would hear of it.

## Consequences

- What others can still work out, as they can about a diet, never with the reason:
  - The labels of a bingo are what somebody at the table can get (ADR 0025). At a table of two, whoever leaves something
    out themself and doesn't find it on any card knows that the other one doesn't get it either. Whoever manages the
    session can ask that on purpose, by leaving out everything and starting a game. By changing their own diet they
    could before.
  - Whoever manages a session can roll a round with little on the shelf and see who gets no pan.
  - Over an evening, what is never in somebody's pans shows in the history.
- A left out ingredient still has to be checked for the others: it stays in the review.
- `Diet.of` reads the rows of its user. They are loaded only when asked for, since every request loads the signed-in
  user; whoever asks for many gets them by `UserRepository.eaters`. `test_budgets.py` holds that for a
  round, `test_left_out.py` for a bingo and a warning.
