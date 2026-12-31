# Handoff: eight feature packages

State of 2026-12-31. For whoever goes on with this work, person or agent, on another machine. Delete this file with the
last merge into `dev`.

The goal: build eight packages, review each by somebody who didn't write it, merge them one by one into `port-v2`, check
everything together, then merge `port-v2` into `dev`. Merging into `dev` and releasing wait for the owner's yes.

## Where things are

All branches come from `dev` at `4f617e0` and are pushed. None is merged into `dev`.

| Package | Branch | State |
|---|---|---|
| Fixes: XP, names, security headers, container, backup | `port/fixes` | reviewed twice, **merged into `port-v2`** |
| New Year countdown, unanswered roll | `port/moments` | built, corrected, second review cut short, findings open |
| Kitchen: starter list, several at once, search | `port/kitchen` | built, corrected, second review cut short, findings open |
| Ingredient bingo | `port/bingo` | built, reviewed, corrections: two points left, one of them half done |
| Personal recap | `port/evening` | built, reviewed, corrections: one half done, none seen in a browser |
| Pair a screen by code | none yet | brief below |
| Co-hosts and cheers | none yet | brief below |
| Leaving out single ingredients | none yet | brief below |

## Start on the new machine

```bash
git fetch origin
git switch port-v2 && ./setup.sh --browser
git worktree add .claude/worktrees/kitchen port/kitchen     # one for each branch worked on at the same time
```

A worktree needs its own `./setup.sh`, or links to the `venv` and `front/node_modules` of the main checkout. As links they
show up as untracked: stage explicit paths, never `git add -A`.

## Order of work

1. Finish the open points of the four branches below, each on its own branch.
2. Merge them into `port-v2` one at a time with `--no-ff`. `docs/adr/README.md` conflicts every time: keep all rows, in
   order. Expect more in `GLOSSARY.md`, the locales, `front/CLAUDE.md`, `Dashboard.tsx`, `MainScreen.tsx` and the recap page.
   After each merge regenerate the client and the wire fixtures if the API changed, and run `./check.sh`.
3. Build the last three packages on top of `port-v2`, since they build on the bingo and the names. Review and merge them.
4. Check everything together, see the end of this file.

ADR numbers are given out: 0025 bingo, 0026 displays, 0027 left-out ingredients, 0028 unanswered roll, 0029 co-hosts,
0030 cheers, 0031 starter list, 0032 failed logins.

Alembic's head on `dev` is `c6d2a8f4b103`. The bingo adds `29c429301a68` on top of it. Each later revision has to follow the
one merged before it, so that there is one head.

## Open points

### `port/moments` (at `6c79c2f`)

1. **Should fix.** At 360 px the card at the bottom covers the last button of some dialogs, and scrolling doesn't free it:
   import and export of ingredients at 360x740, the rules at 360x740 and 360x568. Those dialogs aren't `centered`: antd moves them down by
   `top: 100px`, which uses up the 76 px of padding on `.ant-modal-wrap` in `front/src/antd.css`. Give them about 176 px, or
   put the space below `.ant-modal` itself, then measure the three again.
2. A tab copied from another while its roll is under way answers the next wish for a new pan with the old one, for ten
   minutes at most. ADR 0028 doesn't name it.
3. ADR 0028 says another tab keeps its id for the same user only. A join is kept under nobody (`null`): after signing out in one tab,
   somebody else who joins under the same name in the other gets the first guest's account within ten minutes. Found by reading, and
   so already on `dev`. Close it if it is simple, else name it.
4. `check.sh` doesn't run the end-to-end tests when `back/test/e2e_server.py` changes.
5. Nothing on a push starts `python -m back.src.main` itself any more. Let `e2e_server.py` swap the evaluators and then
   call `runpy.run_module("back.src.main", run_name="__main__")`.
6. ADR 0006 says the end-to-end tests run `back.src.main`: add a note to its status and its row in the README.

Not checked on the last commit: the full backend suite's verdict; the greeting across pages in a browser (once, confetti not
thrown again, shown to somebody who opens the app in those seconds); the countdown phase over dialogs; 1440x900; dark mode.

**`dev` itself has a date problem that this branch fixes:** on 1 January two screenshot tests fail, since the first pan earns
"Happy New Year" and the recap's shorter date moves the tag beside it (`6c79c2f`).

### `port/kitchen` (at `6f6a223`)

1. **Must fix** (found by reading, confirm by running). Closing and reopening the dialog while an import is under way can still
   add the list twice: `openRef` in `addSeveral.ts` is checked before sending, not after, and a reopened dialog knows nothing of the import still
   running. Remember the running import per session outside the dialog and let a reopened one wait for it. Leaving the page
   and coming back is the same path.
2. **Should fix.** A fetch that hangs blocks the list, since the retry is only scheduled after a failure and the transport has no
   timeout. Give up after about 10 s and treat it as a failure.
3. **Starter list,** by its own rule "when in doubt name it": add fructose to `jalapenos`, `mustard`, `hotSauce`, `zucchini` and
   `mayonnaise`, lactose to `aioli` and `bacon`. `CHILI` on `chorizo` is debatable, it is usually paprika.
4. The review's text pushes the last allergens and the buttons below the fold on a phone in German. Shorten it, e.g. "Lies die
   ganze Zutatenliste und tippe alles an, was drin ist oder drin sein kann. Was schon angetippt ist, kann unvollständig sein.
   Ohne Packung zählt, was du weißt. Wenn du es nicht sagen kannst, überspring die Zutat." Then measure at 360x740 and
   320x568 whether somebody can confirm without having seen all seven, the second ingredient too.
5. An older answer can overwrite a newer one in the cache (`latestIngredients` in `changes.ts`): the kitchen looks empty until
   the next fetch. Adds nothing twice.
6. ADR 0031's title says "obvious", its decision says "contains or often contains". Rename title, file and links.
7. `kitchen.reloading` says "Ohne Verbindung geht das nicht" also when the server refuses, e.g. for a deleted session, and
   retries every 3 s until the dialog closes.

Accepted: two phones that send within the same moment can still add twice. Closing that needs the backend.

Not checked on the last commit: every browser run of the second review, and the contrast of the allergen lines.

**For the owner:** the starter list's allergens and categories come from general knowledge, not from a source. Nobody is asked to
confirm the categories later. Raclette cheese is listed as vegetarian although some is made with animal rennet, barbecue
sauce as vegan although some contains honey or anchovies.

### `port/bingo`

At `08a6d8d`. The first review broke the rules, transactions and permissions on purpose and found nothing wrong. Its eight points were
about the screens; six are done, two are left. **The corrections weren't reviewed.**

1. The recap's bingo card says "3 spielen mit" / "3 people are playing", wrong for a closed session. In
   `front/src/shared/bingo/BingoWinners.tsx` move the `<ol>` into a component of its own and use only that in
   `front/src/features/recap/RecapBingo.tsx`. Test that `bingo.players` isn't shown there.
2. Room for the tick on a stamped cell with five lines is **half done** (`08a6d8d`), and nobody has looked at it. Open a card with
   every cell stamped and in a full line (bold) at 320, 360 and 1440 px: 24 or more ingredients, among them "Getrocknete Tomaten in
   Öl eingelegt" and "Geräucherter Räuchertofu mit Mandeln", start the bingo, then `POST /api/pans/generate` with `num_fill` 24 and
   `num_sauce` 2. The tick must not touch the first line and no line may be cut in half. Else change `aspect-ratio`,
   `padding-top` or `.tick` in `BingoCard.module.css`.
3. Look at the hint, a partly stamped card, the dashboard on a phone, and the English screens.
4. Not run since `110837d`: the full backend suite and the full Vitest suite. The whole Playwright run with `screenshots.spec.ts` never ran on this
   branch. No baseline should change. To compare without touching them, run in `front/` with `E2E_SCREENSHOT_DIR` set to a copy of
   `front/e2e/__screenshots__` and `E2E_RUN_DIR` to an existing empty folder.
5. For the second review: a win is told only together with the game that shows it (`shared/bingo/useHeldBingo.ts`), and wins of a
   replaced game are dropped from `pending`.

Seen beside it, not fixed: the recap is up to 226 px too wide on a phone when ingredient names are as long as allowed and hold a very
long word. Probably older than the bingo. The element wasn't found.

### `port/evening`

At `f30db13`. The first review found all figures right and nothing that must be fixed. Its eight points are answered, but
**nothing of that was looked at in a browser, and the corrections weren't reviewed.** Paths are below `front/src/features/recap/`.

1. Long names on tilted paper are **half done** (`f30db13`): `.name` in `story/Story.module.css` got `padding-inline: 0.25em`. Open the
   story at 360x740, 320x568 and 740x360 with names near 100 characters and look at the opening, first pan, favorite, top
   ingredient and the photos (`.photoName`). The "…" must be whole. Else take `--rc-font-size-story-name` down a step or give
   `.scrap` more room.
2. With real touch events at 360x740 and 740x360: hold a vertical scroll for 9 s, the card must stay and get its full 7 s after
   lifting; lift one of two fingers, it must stay; after a tap, a swipe, "Weiter" and "Noch mal" the story goes on by itself.
3. In the browser: recap, story, reload, text, back to the story, close; then Back must leave the recap. The same after opening
   `/recap/<key>/me` directly.
4. Look at the shared image with a golden first or favorite pan, ingredients on and off.
5. Not run on the last commit: the full `npm run lint`, the full Vitest suite, `front/e2e/recap.spec.ts` (never run by the author; the
   reviewer's run passed before the corrections). The backend hasn't changed since its suite passed.
6. Safari was never tried: after "Noch mal" the story must go on by itself there.

### Merged fixes: not proven

The README's restore step in the container that can only write to its volume was never run. By reading it should work: the volume
belongs to the app's user. Try it once on a copy before updating a server.

## How the packages are built and reviewed

- One worktree and branch per package. Whoever reviews didn't write it, reads the whole diff against the brief and changes
  nothing. Findings are must fix, should fix or nit, each with how it is known (ran it, read it). The author fixes them, then
  the corrections are reviewed too: the second look found real mistakes every time.
- Reviewers prove what they suspect with real evenings: two phones at once, a lost answer, a reload, a closed or deleted
  session, a party, a guest, a seated guest, midnight, 60 pans, somebody with allergies. They also break the code on purpose
  and see whether a test notices.
- Run full suites, builds and browsers one at a time or with few workers: they made each other fail on 8 cores.
- `front/e2e/pictures.spec.ts` failed once at the click on "Entfernen" on a busy machine and passed 12 of 12 on a quiet one.
- Look at every screen at 360x740 and 1440x900, light and dark, in both languages, with long names.
- Screenshot baselines are only updated by the CI run made for it (`update_screenshots`).

Binding for all packages, besides the rules in `CLAUDE.md`:

- Nothing the whole table can read may tell of one person's diet.
- `Drawable` alone decides what a roll may draw, `Permissions` who may change what.
- A new GET only reads. A polled one is `revalidated=True` and has a budget in `test_budgets.py`.
- Warm, hand-made cut-paper look, antd through theme tokens, no gradients, glow or emoji in the interface. No WebGL needed.
  Works at 360 px, with reduced motion, keyboard and screen reader.
- German says "du". Texts are plain and short, without em or en dashes.

## Brief: pair a screen by code (`port/displays`, ADR 0026)

The dashboard on a TV needs somebody signed in today, and a guest signed in there counts as a person in the standings. Wanted:
pair a screen by code, read-only, revocable.

**Terms** for the glossary: **Display** (a paired screen, no user), **pairing code**.

**Backend**

- Table `display`: hash of its token (never the token), code and when the code expires while it waits, session (null until
  paired, deleted with the session), who paired it (set null if that user goes), when. Module `interactor/displays.py`.
- `POST /displays`, no sign-in: the TV gets an opaque random token (recognisable prefix, not a JWT) and a short code of
  characters that can't be confused, valid for 5 minutes. Limited per address in the style of `auth/throttle.py`. Expired
  waiting rows are deleted whenever one is made.
- `GET /displays/me`, display token: waiting (code, expiry), or paired with the session as the dashboard needs it, its
  party, the join code (the screen stands at the table) and the language of whoever paired it. No write in it.
- Whoever manages a session pairs by typing the code, lists its displays and unpairs one. Wrong codes count towards a limit, and wrong
  and expired get the same answer.
- A display may call only what the dashboard polls: the stats, the ingredient of the hour, the bingo game without a card, each
  **only for its own session or that session's party** (all time: decide, and say why). Everything else refuses it by default: keep
  `@require_auth` for users only and give those few endpoints an explicit guard. Prove it with a test that goes through
  every registered endpoint with a display token and expects 401 or 403 except for the listed ones.
- **Traps:** `_state_tag` in `api/base_api.py` names a poll's answer by `authenticate().id`: a display and a user with the same
  number must never share a tag. Answers built "for the signed-in user" (`get_current_user`) in those endpoints.
- Budgets for the display's polls. Expired or unpaired: 401.

**Frontend**

- Public route `/tv`: a big, legible waiting screen with the code (made anew when it expires) and one sentence on where to
  type it. Once paired the dashboard fills the page, keeps the screen on and offers fullscreen. Unpaired or its session deleted:
  back to a new code. The display's token has its own storage key, only `/tv` uses it, and a 401 there never signs out a user of
  the same browser. Reuse `Dashboard`, don't fork it; its cards must work without a signed-in user, without navigation or
  dismiss buttons.
- In the session's settings a section "Screens" for whoever manages it: type a code, list, unpair with a confirmation. A hint
  on the dashboard's toolbar, and a link to `/tv` where people would look.
- **Out of date:** the dashboard, paired or not, says when it has had no answer for 20 seconds ("No connection since 21:14"),
  stops celebrating and recovers by itself. A 304 counts as an answer. Time by this device's clock, tested with fake timers.
- An end-to-end test with two browser contexts: TV shows a code, manager pairs, TV shows the dashboard and a rolled pan,
  manager unpairs, TV shows a code.

## Brief: co-hosts and cheers (`port/table`, ADR 0029 and 0030, two separate commits)

**Co-hosts.** Only a session's creator or an admin manages it today; with their phone away the evening is stuck. The creator
or an admin can let members manage it too. Glossary term **Co-host**; "Mitgastgeber" is gendered, find a short neutral German wording such
as "verwaltet mit" and use it throughout.

- A NOT NULL flag on the membership (`user_sessions`), default false. Not for seated guests, who have no phone; a guest with
  a phone may be one.
- A co-host may do all that `manage_session` covers **except** delete the session and appoint or dismiss co-hosts. That
  includes rounds, seating, stating a seated guest's diet anew (ADR 0018: extend its reasoning in the new record), pairing, bingo, event configs,
  linking parties, removing a photo. Everything asks `Permissions`: go through every use of `manage_session`,
  `may_manage_session` and `created_by_user_id` in both apps and decide each, also `session_creator_id` in `dto/pan.py` and
  the creator in `label_warnings.py`.
- A co-host may step down. A creator is never one. Once dismissed, the next request is refused.
- The frontend compares `created_by_user_id` with the user (`front/src/model/permissions.ts`). Let the backend say it instead: a field
  for the viewer on `SessionDto` and `SessionSummaryDto`, plus one for deleting and appointing, without a query per session in lists.
- In the session's settings a list of the members with a switch. The start page keeps working for co-hosts (reactivating).
- Its polled answers change when it changes; test it.

**Cheers between the sessions of a party.** A member of an active session sends one of four preset greetings (more cheese,
enjoy your meal, cheers, you're doing great) to another active session of the same party: an enum on the wire, texts in the
locales, no free text.

- Told in the receiving session through `Events.announce` with its own type `cheer`, the way `round` is (not switchable, no effect on the
  rhythm of ADR 0024), naming the sending session and who sent it. News for two minutes (`_LASTS`).
- One per sending session every 15 seconds, else `too_many_requests`; forgotten at a restart. `Permissions` decides who
  may, `refuse_if_closed` for both ends.
- On the dashboard's party view and reachable on a phone: choose the greeting, and the session if there is more than one other.
  Shown on the receiving table's big screen and phones like other notices, never over a roll.
- Follow the skill `add-session-event`, the demo's seed included. Test that the whole table hears it once and nobody elsewhere.

## Brief: leaving out single ingredients (`port/dislikes`, ADR 0027)

Somebody hates olives. Each user can leave out single ingredients of a session. This is taste, not allergy, and stays clearly
apart from it.

- A table of user and ingredient, deleted with either (`user_left_out_ingredient`, or a better name). Per session, since each
  has its own catalog; the ADR says so, and why not by name (`Diet` has to answer in SQL too).
- `Diet` stays the only one that decides. `Diet.of(user)` carries the ids. `allows`, `ingredient_filter`, `awaits_check`,
  `awaits_check_filter` and `allows_from` respect them. `tolerates`, `avoided_among` and `contains_avoided` don't, since they
  are about allergens, so a hand-picked pan with it still works. `apply_to`, `normalized`, equality and hashing must not trip over
  the new field. `test_diet_sql.py` compares both forms: extend it.
- What is built on `Diet` follows by itself: rolls, bandit, rounds, counts, ingredient of the hour, trades, the bingo's labels.
  Check each with a test that fails without it, and watch the budgets: `Diet.of` is called in loops.
- Nobody else learns of it: no answer about another user, no event, nothing on a display. With everything left out, a roll
  says there is nothing to draw and names this reason too.
- Put and remove one's own, for an ingredient of any active session. `IngredientForUserDto` carries it as `left_out`, apart from
  `applicable` and `awaits_check`.
- In the kitchen's list a quiet control on each ingredient ("not for me") and a folded group of those left out, with undo. The
  wording says that it is for taste, and that allergies belong in the settings, where they apply to every session. The counts on
  the draw page follow at once (`report`). A seated guest has no phone: out of scope, the ADR says so.
- Glossary term. Schema by the skill `change-schema`.

## The check at the end

- One Alembic head, an upgrade from a database of the last release, regenerated client and fixtures without a diff.
- `./check.sh --all`, read to the end of its verdict.
- Countdown, bingo, a cheer and a celebrated pan on the same dashboard, on a phone and on a big screen, also in fullscreen.
- `front/src/model/names.ts` against `back/src/interactor/names.py` once more.
- No private names, addresses or machine paths anywhere.
- Then ask the owner before merging into `dev`, and let CI make the new screenshot baselines. The recap's four change for its new
  button.
