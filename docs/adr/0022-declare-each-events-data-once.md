# Declare each event's data once

- Status: accepted
- Date: 2026-12-24

## Context

What an event says beside its message was a JSON object that nothing described but a comment. Each writer built it,
each reader in the backend picked fields from it by name, and the browser guessed them again behind checks of its own.
A renamed field or a forgotten type broke nothing visible: people read "Something is happening at the table." How long
a trade can be made was written down on both sides.

Stored events outlive the code that wrote them. Trades from before 2026-12-24 don't name their pans, a type may be
given up one day, and one row that can't be told must not cost anybody the list.

## Decision

- **One declaration.** `back/src/interactor/event_data.py` holds a `TypedDict` for each type. Evaluators build them,
  readers get them from `read(event, shape)`, and mypy checks both. The column stays JSON.
- **One variant per type in the answer.** `EventDto` is a union told apart by `event_type`, and the generated client
  carries it to the browser ([0003](0003-generate-the-api-client-from-typed-endpoints.md)).
- **An old row is told as far as it can be.** Data that doesn't fit its shape is answered as null, a type nobody knows as
  `unknown`. A field that came later is `NotRequired`, and the spec says it may be missing.
- **The backend says when an event ends** (`ends_at`), for a trade and a cheese strike. Whether that is now, the browser
  works out, as an unchanged answer isn't sent again
  ([0013](0013-answer-unchanged-polls-from-a-revision-in-memory.md)).
- **One entry per type in the browser.** `shared/EventDisplay/eventKinds.tsx` holds its text, icon and where a phone shows
  it. A type without an entry doesn't compile.

Rejected:

- Checking what is written when it is stored: a mistake would fail somebody's roll, and mypy finds it before.
- Answering an unknown type under its own name: then no type rules out another in the browser, and nothing there could
  tell it anyway.

## Consequences

- To rename a field or change its type, convert the stored rows in a revision. Without one, the old events of that type
  lose their text and whatever reads them: a golden pan or an ingredient of the hour is gone.
- What decides about somebody's food, `trades.py`, reads only the ids (`TradeIds`), so a trade counts whatever else of it
  is missing. An id that is renamed without a revision makes the guard forget every trade from before.
- The union in `EventDto` and `EventType` have to name the same types; `test_openapi.py` compares them.
