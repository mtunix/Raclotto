---
name: add-session-event
description: Steps for adding a session event to Raclotto, the surprises announced at the table such as a pan swap or a cheese strike. Use when a task asks for a new event type, or changes when one fires or what it says.
---

# Add a session event

Example in the history: `82e36b6` "Add golden pans, cheese strikes and sauce roulette" (an effect on later
rolls, a pan highlight, a trade).

1. **Data** in `back/src/interactor/event_data.py`: a `TypedDict` with every name and number the text needs, in
   `EventData` too.
2. **Evaluator** in `back/src/interactor/event_evaluators/`: `event_type`, `reacts_to`, a default `cooldown`, and
   `Triggered(message, data)`. The message is English, for the record; the frontend builds its text from `data`.
   - `Events` decides when a surprise is due and lets the lot say which (ADR 0024), so an evaluator answers only whether
     its event can come on this roll. `weight` is its share in the lot. Override `waits` only for what can't come later.
   - Subclass `ChanceEvaluator` and write `surprise(fact)` to stay away from a young session and a hand-picked pan.
   - It tells people to hand each other food: ask `trade_between` (`back/src/interactor/event_evaluators/trades.py`),
     never a diet.
3. **Register** it in `default_evaluators` in `back/src/interactor/events.py`. There too: `SHARED_EVENT_TYPES` if a party shares it (then also `SharedEventType`),
   `LASTING_EVENT_TYPES` if later rolls depend on it.
   In `ends_at` there if a clock ends it.
4. **Type** in `back/src/dto/event.py`: `EventType`, and a variant with its data in `_AnyEventDto`. Add it to the list in
   `back/test/integration/test_openapi.py`.
5. **An effect on later rolls** is a module of its own that reads the latest event, like
   `back/src/interactor/cheese_strike.py`; `PanRoll` applies it only while `Events.enabled`. A pan that should show it
   needs `back/src/interactor/pan_highlights.py`, and its text and icon in `front/src/shared/PanCard/PanCard.tsx`.
   A new column: the skill `change-schema`.
6. **Test** it alone, `Events([MyEvaluator()])`, in `back/test/integration/test_events.py`; an event of chance or one with
   an effect in `back/test/integration/test_chaos_events.py`. When surprises come is `back/test/integration/test_event_rhythm.py`'s.
7. **Client:** `cd front && npm run gen:api`.
8. **Frontend:**
   - `events.types.<type>.name` and `.message` in both `front/src/locales/{de,en}/translation.json`; a text with a
     number takes `message_one` and `message_other`.
   - An entry in `KINDS` in `front/src/shared/EventDisplay/eventKinds.tsx`, which doesn't compile without one: its icon,
     its text and where a phone shows it. A case in its test.
   - `front/src/lib/api/changes.ts` if it alters more cached answers than the roll already does.
9. **Term** in `GLOSSARY.md`.

## Traps

- **Stored events outlive the code** (ADR 0022): a field added later is `NotRequired`, and one that is renamed or gets
  another type needs a revision, or old events are told as "Something is happening at the table." and no longer
  count: not as a golden pan, and with an id renamed not as a trade, which guards whoever avoids an allergen.
- **A new event shifts the demo evening,** whose events share one random source, and the twin pan it has to
  show may be gone. If `back.test.integration.test_demo` fails, try the next numbers for `_SEED` in `back/src/demo.py`
  until it passes; it can take several.
- `/events` answers from the database's revision (ADR 0013), so it can't say that something is over, only
  when it will be (`ends_at`). The browser goes by the server's clock (`front/src/lib/api/serverClock.ts`).
- The whole table reads an event: nothing in its `data` or message may tell of somebody's diet (ADR 0018).

## Done when

- `./test.sh back.test.integration.test_events back.test.integration.test_chaos_events back.test.integration.test_openapi back.test.integration.test_demo`
- `./test.sh front/src/locales front/src/shared/EventDisplay`
- `./check.sh`
