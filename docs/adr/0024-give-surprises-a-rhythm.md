# Give surprises a rhythm

- Status: accepted; the wait for the next ingredient of the hour superseded by [0037](0037-change-the-ingredient-of-the-hour-on-the-hour.md)
- Date: 2026-12-29

## Context

Each event type had a pause of its own and knew nothing of the others. A pan swap came with the first roll that allowed
one, always around the tenth minute and then every hour, and so did the ingredient of the hour; only golden pan, cheese
strike and sauce roulette drew whether to fire. Evenings went alike, several surprises came at once, and then nothing
did for more than half an hour. In a round it showed most: one tap brought several, and the next rounds none.

Measured on 40 simulated evenings each, of three hours and six people:

| | People roll by themselves | Only in rounds, every 20 minutes | Both | Two places of a party, one of them |
|---|---|---|---|---|
| Surprises in an evening, before | 13.2 | 13.3 | 13.5 | 12.5 |
| after | 13.3 | 9.0 | 14.2 | 13.2 |
| Longest silence in minutes, median and worst, before | 36, 48 | 40, 60 | 44, 55 | 37, 53 |
| after | 21, 32 | 20, 40 | 21, 28 | 23, 30 |
| Less than 5 minutes after the one before, before | 27 % | 49 % | 34 % | 24 % |
| after | none | none | none | 4 % |

## Decision

- **One rhythm for all types,** in `Events.record`. After any surprise the table has 8 minutes to enjoy it. From then on
  each roll draws whether it has been quiet for long enough, which is certain after 16 minutes. Where people roll by
  themselves, half of the pauses came out under 13 minutes and nine in ten under 19.
- **The lot names one type,** by weight, of those whose own pause is over. If that one can't come, as a swap without a
  partner can't, none does: the next roll draws again. Trying the others in its place would leave the trades, which need
  two pans, to evenings without any other type.
- **Never the same type twice in a row** if another can come.
- **A type's own pause stays the least there is between two of it.** One shorter than 8 minutes is honoured: whoever sets
  2 minutes wants them. A type that is switched off stays off.
- **Three things don't wait:** an ingredient of the hour for the first pan of a session, twin pans, which are about the
  two pans just rolled, and whatever `announce` is told, a round or a warning of an allergen. `announce` starts no pause
  either.
- **A cheese strike needs cheese:** somebody rolled some at that table in the last 30 minutes.
- **A golden pan in a round may go to the next in the same round.** The round's result tells both, and the
  XP is doubled all the same. It was so with 86 % of the golden pans of simulated rounds before, and is now with all.

Rejected:

- A schedule drawn when a session begins: it would run on while nobody rolls, and needs a table of its own.
- A chance per roll for each type: ten people would get five times the surprises of two.
- Counting rolls instead of minutes: a table that rolls in rounds would get one with every round and no time for it.

## Consequences

- The evening's rhythm needs nothing stored but the events themselves: one query for the last of each type.
- Whoever changes a pause, a weight or a condition changes the evening for every type. `test_event_rhythm.py` plays
  evenings with a fixed seed and holds what this record promises.
- Tables that roll only in rounds get at most one surprise a round, and so fewer than before.
- Until 2026-12-29 the settings stored 60 minutes for every type as soon as somebody saved one. Such a row can't be told
  from a pause somebody meant, so it stays in force until it is changed in the settings.
