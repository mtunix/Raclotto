# Let a bingo game choose its size

- Status: accepted; supersedes the fixed five by five in
  [0025](0025-let-bingo-marks-belong-to-the-game.md)
- Date: 2026-12-31

## Context

Every pan rolled marks every card, so a table that rolls quickly fills a line of five within a few pans. The table should
decide how long a game lasts. The size came with an update in the middle of an evening: a game was running, and pages of
the release before stayed open on phones.

## Decision

- **Whoever starts a game picks 5×5, 6×6 or 7×7.** The size belongs to the game, and all its cards share it. A win stays
  one full line from edge to edge: a row, a column or one of the two diagonals.
- **Nothing smaller than 5×5.** The page of the first release reads 25 cells by their place and crashes on fewer. Of a larger
  card it shows the first 25 cells as five by five, which is wrong until it is reloaded, but works.
- **A start that names no size means 5×5,** which is what such a page sends. Games from before are 5×5 by the column's
  default, with their cards, marks and winners.
- **6×6 has no free centre,** since its middle is no cell. A card has 24, 36 or 48 labels, and a game needs as many.
- **The labels are chosen as before,** by `Drawable` and `Diet` alone (0025). A game that lacks some for its size is refused:
  one that filled up its cards with names nobody at the table gets would have cells no pan can mark.

Rejected:

- A free cell at a random place of a 6×6: it has to be stored for each card, and helps some cards more than others.
- Several lines to win, instead of larger cards: how near somebody is to a win would no longer show at a glance.

## Consequences

- One 7×7 card shows more of the game's labels than a 5×5 does. It tells nothing new: whoever compared enough cards could
  always see all of them, and what a missing one says is in 0025.
- With 36 and 48 a start also says whether the table has that many names. That is a number, of no person and no ingredient.
- A downgrade of the database deletes games of another size than 5×5: the code before can't read them.
