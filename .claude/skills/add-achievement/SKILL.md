---
name: add-achievement
description: Steps for adding an achievement to Raclotto, or giving an unfinished one its rule. Use when a task asks for a new achievement or badge, or changes what one asks for.
---

# Add an achievement

Examples in the history: `c234090` "Implement seven achievements" (many rules at once), `1d28a39` "Give
ingredients traits and finish eight achievements" (rules that ask what an ingredient is).

1. **Key.** Add `<key>` to `AchievementKey` in `back/src/entity/achievement.py`.
2. **Seed.** Add it to `back/src/driver/seed_data.py`: `title` (English, for logs), `value` (XP), `hidden`. It needs
   no migration: every start creates and updates the seeded achievements.
3. **Rule.** Write `back/src/interactor/achievement_evaluators/<key>_evaluator.py` with the class `<Key>Evaluator`
   (a test wants that name). `progress(history)` returns 0.0 to 1.0, and 1.0 unlocks. Then set what differs from the
   defaults in `back/src/interactor/achievement_evaluator.py`:
   - `reacts_to`: the facts after which it is judged; the default is only `PanRolled`.
   - `audience(fact)`: whom it judges; the default is whoever caused the fact.
   - `revocable`: whether it can be lost again; then react to the facts that take it away too
     (`PanDeleted`, `PanRated`, `CatalogChanged`).
4. **Register** it in `EVALUATORS` in `back/src/interactor/achievement_registry.py`. A key without a rule yet goes
   into `UNFINISHED` there; only somebody who holds it sees it listed.
5. **Test the rule** in `back/test/unit/interactor/test_achievement_evaluators.py`, with its builders `history(...)`,
   `pan(...)` and `counting_as(...)`: just short of it, just reached, and somebody else's pans. What depends on
   which fact arrives, or on losing it, goes into `back/test/integration/test_achievements.py`.
6. **Client and fixtures:** `cd front && npm run gen:api`, then from the root
   `venv/bin/python -m back.test.export_wire_fixtures`. The fixtures list every achievement, so their diff is long.
7. **Texts:** `achievements.<key>.title` and `.description` in `front/src/locales/de/translation.json` and
   `front/src/locales/en/translation.json`.

## Traps

- A rule never queries. What it lacks becomes a field of `History`, filled once for all rules by `record` in
  `back/src/interactor/achievements.py`.
- What an ingredient is comes from `Ingredient.counts_as(trait)`, never from its name or its allergens.
- `history.pans` are the subject's pans in this session, `history.own_pans` those of every session,
  `history.session_pans` everybody's in this one.
- Name an achievement by key nowhere but in its evaluator and the registry. The exception is
  `back/src/interactor/card_frames.py`: an achievement may unlock a card frame, unless it can be lost.

## Done when

- `venv/bin/python -m unittest back.test.unit.interactor.test_achievement_evaluators back.test.integration.test_achievements back.test.unit.test_architecture`
- `cd front && npx vitest run src/locales` (names every missing text)
- `./check.sh`
