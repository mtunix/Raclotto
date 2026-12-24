---
name: add-session-event
description: Steps for adding a session event to Raclotto, the surprises announced at the table such as a pan swap or a cheese strike. Use when a task asks for a new event type, or changes when one fires or what it says.
---

# Add a session event

Example in the history: `82e36b6` "Add golden pans, cheese strikes and sauce roulette" (an effect on later
rolls, a pan highlight, a trade).

1. **Evaluator** in `back/src/interactor/event_evaluators/`: `event_type`, `reacts_to`, a default `cooldown`, and
   `Triggered(message, data)`. The message is English, for the record; the frontend builds its text from `data`,
   so put every name and number in there.
   - By chance: subclass `ChanceEvaluator`, set `chance`, write `surprise(fact)`. It then stays away from a young
     session, a hand-picked pan and a roll that caused another event.
   - It tells people to hand each other food: ask `trade_between` (`back/src/interactor/event_evaluators/trades.py`),
     never a diet.
2. **Register** it in `default_evaluators` in `back/src/interactor/events.py`: those that wait for a condition
   first, chance after them. There too: `SHARED_EVENT_TYPES` if a party shares it (then also `SharedEventType`),
   `LASTING_EVENT_TYPES` if later rolls depend on it.
3. **Type:** `EventType` in `back/src/dto/event.py`, and its `data` in the comment on `EventDto`. Add it to the list in
   `back/test/integration/test_openapi.py`.
4. **An effect on later rolls** is a module of its own that reads the latest event, like
   `back/src/interactor/cheese_strike.py`; `PanRoll` applies it only while `Events.enabled`. A pan that should show it
   needs `back/src/interactor/pan_highlights.py`, and its text and icon in `front/src/shared/PanCard/PanCard.tsx`.
   A new column: the skill `change-schema`.
5. **Test** it in `back/test/integration/test_events.py`; with chance or an effect, in
   `back/test/integration/test_chaos_events.py`, whose `Luck` decides the draw.
6. **Client:** `cd front && npm run gen:api`.
7. **Frontend:**
   - `events.types.<type>.name` and `.message` in both `front/src/locales/{de,en}/translation.json`; a text with a
     number takes `message_one` and `message_other`.
   - A branch in `eventMessage` in `front/src/shared/EventDisplay/sessionEvents.ts`, with a case in its test.
   - An icon in `ICONS` in `front/src/shared/EventDisplay/EventDisplay.tsx`. `isNoticed` decides whether the notice
     shows it.
   - `front/src/lib/api/changes.ts` if it alters more cached answers than the roll already does.
8. **Term** in `GLOSSARY.md`.

## Traps

- **No test notices a missing branch in `eventMessage`:** with both texts there, everything is green and people
  read "Something is happening at the table."
- **A new chance event shifts the demo evening,** whose events share one random source, and the twin pan it has to
  show may be gone. If `back.test.integration.test_demo` fails, try the next numbers for `_SEED` in `back/src/demo.py`
  until it passes; it can take several.
- `/events` answers from the database's revision (ADR 0013), so it can't say that something is over. The browser
  works that out by the server's clock (`front/src/lib/api/serverClock.ts`).
- The whole table reads an event: nothing in its `data` or message may tell of somebody's diet (ADR 0018).

## Done when

- `venv/bin/python -m unittest back.test.integration.test_events back.test.integration.test_chaos_events back.test.integration.test_openapi back.test.integration.test_demo`
- `cd front && npx vitest run src/locales src/shared/EventDisplay`
- `./check.sh`
