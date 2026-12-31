# Change the ingredient of the hour on the hour

- Status: accepted
- Date: 2026-12-31

## Context

Since [0024](0024-give-surprises-a-rhythm.md) every ingredient of the hour but a session's first waited like any other
surprise: for the end of the table's pause, and for the lot to fall on it. Each surprise in between starts the pause anew.
On a busy evening a pan swap came half a minute before the hour was up, and the old ingredient stayed on every screen
with the time it was chosen at, for much longer than its name says. People took it for broken.

## Decision

**The ingredient of the hour doesn't wait.** The first roll after its hour (or the session's frequency) brings the next, also
right after another surprise. It starts a pause for the others, as it did before.

## Consequences

- It is told in the pause after another surprise now and then, about once an hour at most.
- Without the ingredient in the lot, the other types come a little more often.
- It still takes a roll: while nobody rolls, the old one stays.
- Where its frequency is set to 8 minutes or less, its picks take up the pause every time, and hardly any other surprise
  comes. From 15 minutes on it makes little difference.
