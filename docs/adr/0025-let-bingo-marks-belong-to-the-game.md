# Let bingo marks belong to the game

- Status: accepted; the fixed five by five superseded by [0035](0035-let-a-bingo-game-choose-its-size.md)
- Date: 2026-12-31

## Context

A bingo game runs beside the rolls of a session: everybody has a card of ingredient names, and every pan rolled marks
what is in it on all of them. Four things have no obvious answer. What does a card count that somebody takes an hour
later? What becomes of a mark when the pan is deleted, the ingredient renamed or empty, a diet changed? Which pans
count? And which names go on the cards, when the whole table can compare them and nobody's diet is the table's business
(ADR 0016)?

## Decision

- **Marks belong to the game, not to a card.** Every rolled pan is a turn. The game keeps for each of its labels the
  last turn that marked it, a card the turn it was dealt at. Marked on a card is what was marked after that. So no
  card starts with marks, and a late one takes part from its first pan.
- **Anyone signed in may take a card,** as anyone may roll. The card alone makes nobody a member.
- **Every rolled pan counts,** whoever eats it, those of a round too. A hand-picked one doesn't: with it anybody could
  fill their own line.
- **The labels are frozen at the start,** each with the ids of its ingredients. A pan marks a label by one of these ids,
  if that ingredient still has the name. Editing the catalog can take a label out of the game, but not put another
  ingredient in its place.
- **Marks and wins stay,** whatever becomes of the pan, the ingredient or the diet. What a table has cheered for is not
  taken back.
- **The labels are what somebody at the table can get:** what `Drawable` offers and the `Diet` of at least one member
  allows. Whoever compares enough cards can see that something on the shelf is on none of them, and so that nobody at
  the table gets it. They never see why, nor whom it is about, except at a table of two: there it is the other one.
  That is accepted: the alternative is a cell no pan can ever mark. What a member only leaves out for its taste is a
  label all the same (ADR 0027).
- **A label is shown as run out by the shelf alone.** One that only a changed diet put out of reach stays open, since
  showing it would tell of that person.
- **One game for a session.** Starting anew names the game it replaces, so two people can't start two; it throws the
  old one away.

Rejected:

- Marks stored with each card: twenty cards to write for every pan, and nothing to know a late one's from.
- Reading the marks from the pans of the session: they would vanish with a deleted pan, and SQLite gives its id out
  again.
- Comparing the times of pan and card: a clock that is set back changes the game.
- Labels by each player's own diet: a card would then tell what its owner eats.
- Every name on the shelf as a label: at a vegan table half of a card could never be marked.

## Consequences

- A roll writes one row for the game and one for each winner, however many people play. `test_budgets.py` holds that.
- Who has won is stored with the card and announced as the event `bingo`, which like a round isn't an `EventType`: it
  can't be switched off and is no surprise (ADR 0024). The event names its game: once that is replaced, only the feed
  still tells of the win.
- Whoever joins after the start brings no labels of their own diet along: until the next game, the names only they could
  get are missing.
- With fewer than 24 names to put on a card, no game starts.
