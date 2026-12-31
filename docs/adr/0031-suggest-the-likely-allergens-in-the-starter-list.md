# Suggest the likely allergens in the starter list

- Status: accepted; who is told that they arrive unchecked narrowed by [0034](0034-take-what-the-form-says-for-a-check.md)
- Date: 2026-12-31

## Context

A new session's kitchen can be filled by ticking things off a starter list of the app. 0016 rejected guessing
allergens: where the app guesses some of them, the absence of a guess reads like information. A starter without any
allergen would read the same way, though, and walnuts without nuts look like a mistake of the app. Whoever checks
afterwards starts from what is there, and histamine and fructose, which no label has to declare, are easily forgotten.

## Decision

- **Each starter names the allergens such a thing contains or often contains.** When in doubt it names one: one too many
  costs a look at the package, one too few may cost more.
- **Nothing arrives checked.** Until somebody has checked a starter, nobody who avoids an allergen gets it (0014),
  whatever the list says about it. The list decides nothing about anybody's plate.
- **It only ever adds.** The import never says that an allergen is absent, and no suggestion takes one away.
- **They are stated for each starter, not derived** from its name, its category or its traits. 0016 stays as it is: what
  somebody types or pastes gets no guess, and the only link from a trait is the one from egg to egg.
- **The texts say that it is incomplete:** above the list, once the ingredients are added, and in the review. A stored
  ingredient doesn't tell where its allergens come from, so the review says it about every unchecked one.

Rejected:

- Starters without allergens: the person who checks would have to think of all seven for forty things.
- Checked starters: the app doesn't know the product on the table.
- Storing that an allergen was suggested: it would only matter until the check, which reads the whole label anyway.

## Consequences

- Somebody who checks carelessly and trusts the ticks may miss an allergen. The review shows one ingredient at a time,
  can't check them all at once and asks for the whole list of ingredients.
- An allergen named in doubt stays until somebody takes it off. Left on, it keeps the ingredient from people who could
  have had it.
- `starterList.test.ts` pins which starters name which allergen. Taking one out needs a reason, not only a new
  expectation.
