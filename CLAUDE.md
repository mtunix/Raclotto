# Raclotto

Raclette lottery: users join a session, roll pans of random ingredients, rate them, and earn
XP, levels and achievements. Two apps in one repo:

| Path     | Stack                                                        |
|----------|--------------------------------------------------------------|
| `back/`  | Python 3.14 (`.python-version`), Flask 3.1, SQLAlchemy 2, SQLite |
| `front/` | React 19, TypeScript 6, Zustand + SWR, antd, Vite 8 (`vite.config.ts`, also configures Vitest 5), React Compiler via Babel 7 (Babel 8 silently skips components) |

The code map below and the module docstrings are the reference, with the domain's terms in
`GLOSSARY.md` and past decisions in `docs/adr/`; read the module you are changing before inferring
patterns from its neighbours.

## Where things live

### Backend (`back/src/`)

| Layer | Path | Role |
|---|---|---|
| Routes | `api/*_api.py` | Take DTOs, call a module, return a DTO. Keep thin. |
| DTOs | `dto/` | Pydantic request/response shapes; one canonical DTO per resource (`PanDto`, `LevelDto`, …). |
| Domain modules | `interactor/` | Behaviour behind small interfaces (below). |
| Repositories | `repository/` | Queries over the global `db.session`. Thin on purpose. |
| Entities | `entity/` | SQLAlchemy models. |
| App wiring | `driver/app.py`, `driver/seeding.py`, `driver/seed_data.py`, `api/registry.py`, `api/base_api.py` | Flask app, seeding at every start and its data, route registry (`APIS`), error handlers. |
| Spec | `api/openapi.py` | Builds `back/openapi.json` from the endpoint declarations. |
| Migrations | `driver/migrations.py`, `back/migrations/` | Alembic; the app migrates its database at startup (below). |
| Slow requests | `driver/slow_requests.py` | One app log line per request over `SLOW_REQUEST_MS` (`driver/config.py`): route pattern, status, time, wait for the write lock, queries; never the address, which can hold a secret. |
| Revision | `driver/revision.py` | Names the database's state for polls (ADR 0013); every commit of `db.session` makes a new one. A write that bypasses the session (`db.engine`, another process) goes unseen, so don't make one. |
| Frontend serving | `driver/app.py` (`App.serve`) | Files of the frontend build in `static/`, those under `assets/` cached for a year (their names carry a hash); any other non-API path gets `index.html` for the browser router. |
| Pictures | `driver/app.py` (`App.serve_picture`) | `/api/pictures/<key>`: the bytes of a profile picture or a pan's photo, without a token (ADR 0010, 0015); DTOs carry this address (`picture_url`), never the picture. |
| Auth | `auth/` | JWT (carries the user's `token_version`), the `@require_auth` guard, the in-memory login throttle (5 failures per address and account per 15 min; wrong invite tokens per address), generation limit (5 pictures per user per hour, both endpoints) and photo limit (30 pan photos per user per hour). |

Schema changes ship with an Alembic revision (`venv/bin/alembic revision -m "..."`; render it with
`--autogenerate` against a database at head via `RACLOTTO_DATABASE_URL`). At startup `migrate()`
creates and stamps a new database, upgrades an existing one, and refuses to start if a model
column is still missing. Before it upgrades a file it copies it to `backups/` beside it
(`MigrationCopy` in `backup.py`, ADR 0011) and refuses to start if it can't; the newest three copies stay.
`alembic` on the command line makes no copy. Revisions don't import app code: freeze any data they need. A table or
column the models drop stays in the database, listed in `RETIRED_*` (`driver/migrations.py`) so
autogenerate leaves it alone; a revision gives a NOT NULL one a server default.

Every endpoint is typed: `BaseApi.endpoint(route, methods, query=, body=, response=, status=, raises=, errors=, operation_id=, revalidated=)`.

- Declares `response=XDto` / `list[XDto]`, or `status=204`; anything else fails at class definition.
- The handler gets `query=` / `body=` as validated DTOs (path params as plain kwargs) and returns the
  response DTO; returning anything else is a 500.
- `raises=` maps the module errors the handler lets through to an `ErrorSpec` (code, status, title, optional
  detail and `pointer`): an error with kinds (a nested `Kind` enum) kind by kind (`RollError.Kind.NO_INGREDIENTS`;
  the whole class fails at class definition), one without by its class. The machinery answers with the spec,
  logs a mapped 500 and lists the statuses in the spec; a kind left out is an unexpected, logged 500. A handler
  catches a module error only for a side effect (the login throttle) and re-raises it.
- `errors=` lists the statuses the handler and its callees raise as `ApiError` themselves (`found`'s 404);
  400 (invalid DTO) and 401 (`@require_auth`) are implied, as is 413 for a body over `MAX_CONTENT_LENGTH`
  (5 MB, `driver/config.py`; not listed in the spec, like 406/415; waitress refuses past twice that before
  buffering it). A permission check runs inside `with guarded():` (`api/guard.py`), which turns
  `Forbidden` into a 403; a `ClosedSessionError` from any module answers 409 `session_closed`.
- One transaction per request: the machinery commits after the handler returns and rolls back if it
  raises; handlers and modules flush, never commit, except `commit_before_slow_work()`
  (`driver/database.py`) ahead of slow work. A GET's or HEAD's only reads (`begin_reading()`, ADR 0012)
  and always rolls back: whatever writes goes in another method.
- `revalidated=True` marks a polled GET behind `@require_auth`: it answers 304, without running the handler,
  when nothing was committed since the answer the browser kept (ADR 0013). Only for an answer that depends on
  nothing but the address, the database, the signed-in user and the date: no clock time, configuration or
  in-memory state.
- `operation_id` names the generated client function (`rollPan`); unique across the app.
- Responses are plain JSON (`application/json` only, 406/415 otherwise). Errors are
  `{"errors": [ApiErrorDto, …]}` (`ErrorResponseDto`); raise `ApiError` to produce one. Its `code`
  (`ApiErrorCode` in `dto/base.py`) is what the frontend translates; `title` and `detail` are English
  for logs and API users, never shown in the UI.

The deep modules in `interactor/` and what they own:

- **`diet.py` — `Diet`**: the one rule for which ingredients a user's diet allows
  (`allows` in Python, `ingredient_filter` in SQL) and how a diet is normalized
  (meat ⇒ vegetarian ⇒ vegan; fish independent). Whoever avoids one of the seven allergens
  (`SUBSTANCES`) gets only ingredients someone checked (`allergens_checked`, ADR 0014); `tolerates` is that
  half alone, `awaits_check` what only lacks the check, `settle_check` / `settle_import` what a change does
  to the check, and that a check is refused unless it names the `label_version` it is based on and that is still stored. The trait egg enters the allergen egg there; no trait or missing trait ever takes an allergen away or grants a check (ADR 0016). People with allergies rely on it: never re-implement this check, and never write "safe" or "free of" in the UI.
- **`pan_roll.py` — `PanRoll.roll(user, session_key, RollOptions) -> RollOutcome`**: the whole
  roll — eligible ingredients, fill/sauce split, naming, prep type/cheese, session membership,
  XP/level, events, achievements — in the request's transaction; a closed session refuses it. Draws weigh down what the roller
  just had, generated names (`pan_names.py`: wonderwords in English, its own list in German) are in
  the roller's language and keep their adjective unique in the session, and opted-in users get the
  ingredient of the hour. Classic, bandit and
  hand-picked pans all go through it (a hand-picked one ignores the diet's category, never its allergens); it flushes, and a failure in the route after it still
  rolls the whole roll back.
- **`rounds.py` — `Rounds.roll(manager, session, round_id, user_ids, RollOptions) -> Round`**: one `PanRoll` for each ticked
  member, in a drawn order and one transaction (at most `MAX_ROUND`: it holds the write lock); whoever has nothing
  to draw is `skipped`, which only the one rolling may learn (ADR 0018), and one `round` event names the pans
  and keeps the client's `round_id`, so a repeat rolls nothing; `served` says who a round with that id got a pan.
- **`achievements.py` — `Achievements.record(fact) -> AchievementChanges`**: routes report
  what happened (the facts in `facts.py`: `PanRolled`, `PanRated`, `PanDeleted`,
  `IngredientAdded`, `CatalogChanged`, `SessionOpened`, `SessionClosed`, `SessionDeleted`); evaluators declare `reacts_to`, `audience`
  and `revocable`, state one `progress(history)` rule (1.0 unlocks) over the `History` that `record` builds
  (the subject's pans, the session's, drawable fills and sauces), never querying the database themselves,
  reading what an ingredient is from its traits (`Ingredient.counts_as`), never from its allergens or name,
  and are registered in `EVALUATORS` (`achievement_registry.py`) by the achievement's `key` (`AchievementKey`),
  which also names its texts in the frontend; a key without a rule yet goes into `UNFINISHED` there. Only
  a holder sees an unfinished or retired (null `key`) achievement listed. Never special-case an achievement by key or title outside its evaluator. `record` flushes;
  the request commits it together with the change the fact reports.
- **`events.py` — `Events.record(fact) -> list[Event]`**: session events (pan swap, twin pan, golden pan, …) from the
  same facts; evaluators declare `event_type`, `reacts_to` and a default `cooldown`, and a shared type
  (`SHARED_EVENT_TYPES`) may announce in each place of the party (`Triggered.session`). Owns the
  enabled/frequency config, saved (`configure`) and changed (`change_config`) through it (for a
  shared type a party's overrides a session's own, which overrides the global one). A new event type also goes
  into `EventType` in `dto/event.py`, and its name and message, filled from the event's `data`, into
  the frontend's `events.types.<type>`. One that comes by chance subclasses `ChanceEvaluator`; one that tells
  people to hand each other food asks `trade_between` (`event_evaluators/trades.py`), never a diet itself.
  `announce` stores an event without evaluator, config or cooldown (a round's).
- **`golden_pan.py` — `GoldenPan`** and **`cheese_strike.py` — `CheeseStrike`**: the two events with an effect on
  later rolls, read from their latest event: whose roll gets double XP (claimed once, on the event), and whether
  rolls get cheese. `PanRoll` applies them while `Events.enabled`. Whether a strike is over the browser works out
  itself, by the server's clock (`lib/api/serverClock.ts`): `/events` is `revalidated` and can't say.
- **`accounts.py` — `Accounts`**: invites (issue, look up, revoke), creating users, by
  registration, a session's join code (a guest: no password, until `claim` sets one), by whoever
  manages a session for somebody without a phone (`seat`: every diet flag stated, no token; for somebody it seated before, `User.seated`, only with
  `same_person`, and then the diet replaces theirs) or the admin
  seed (`is_admin`), signing in (an unknown account is refused as slowly
  as a wrong password), granting or revoking admin, and changing a password,
  which bumps the user's `token_version` and so revokes every token issued before; a new user
  starts at the lowest level, with the diet given in the same
  request. A migration that adds an allergen sets `allergen_notice_due` for every user (ADR 0014).
- **`permissions.py` — `Permissions(user)`**: who may change what. A session is its creator's to
  rename, close, reactivate, delete, configure events for, roll a round and seat guests in (and change the diet
  of one seated there), and take out of its party (linking two
  takes managing both, a party's shared events managing all of its sessions); a pan its author's; the global event
  configs and default preparation types an admin's. Admins may do all of it except delete someone
  else's pan (only its author may, since its ratings go with it) or add a photo to it (removing one is also
  the session's creator's), and grant or revoke admin for anyone but themselves, so the last admin can't be lost. A guest generates no pictures until they
  keep their account. Rolling, rating and a session's ingredients are open to everyone signed in; a
  session's join code only to its members and admins (`SessionDto.of(session, viewer)` asks). Never
  check ownership in a route.
- **`sessions.py` — `Sessions`**: a session's lifecycle: create (its creator joins), join (a first
  pan joins too; the first join time stays, achievements count it), rename, close (reports
  `SessionClosed`), reactivate and delete (with everything in it; reports `SessionDeleted`). Who may is
  `Permissions`'s question, not this module's. `refuse_if_closed` is the one rule that a closed
  session takes no changes to what happens in it; every module that makes one asks it first.
- **`drawable.py` — `Drawable(session)`**: the one rule for which of a session's ingredients a roll
  may draw (available, named, and for a user what `Diet` allows), and their counts, with those only a missing
  allergen check keeps out. Rolls, the
  ingredient of the hour and the achievements that ask for every fill or sauce read it; never
  filter ingredients for drawing anywhere else.
- **`ingredient_of_the_hour.py` — `IngredientOfTheHour`**: the session's current pick, read from
  its latest `ingredient_of_the_hour` event (which `Events` fires; in a party, one name drawable in
  every place, `shared_candidates`); `PanRoll` adds it, `Levels` pays its bonus.
- **`parties.py` — `Parties`**: link sessions into a party (one joins the other's, or both form
  one) and unlink them; a party left with fewer than two sessions is dissolved, also when one of them
  is deleted. Who may is `Permissions.link_sessions` / `manage_session`.
- **`session_recap.py` — `SessionRecaps().of(session)`**: the recap a session closes with (best,
  worst and boldest pan, favorite ingredient, each participant's pans, XP and stars); read-only.
- **`stats.py` — `Stats().of(scope)`**: the dashboard of one session, a party or all time
  (`SessionScope`, `PartyScope`, `ALL_TIME`), the same figures over a different set of sessions:
  newest pans and events, counters, tonight's standings, each place's figures, ingredients merged by
  name across catalogs, and the all-time leaderboard; read-only.
- **`card_frames.py` — `CardFrames`**: the card frame's options (ring style, accent texture, effect),
  what unlocks each (a level, a permanent achievement, a season) and the refusal of a locked one
  (`FrameLocked`, 403 `frame_locked`); `shown_texture` hides a seasonal texture out of its season.
- **`pan_highlights.py` — `PanHighlights`**: what makes a pan stand out (top rated, ingredient of the
  hour, pan swap, twin pan, golden pan, sauce roulette), for many pans in one query; `PanDto.many` asks it.
- **`levels.py` — `Levels`**: the XP a pan earns and the level it reaches (`award -> Reward`),
  the progress a profile shows, and the level new users start at.
- **`pan_history.py` — `PanHistory`**: the pans of a session or user, sorted, filtered and paged in
  SQL as a whole (never in the browser), and the filter options a session's pans offer.
- **`pan_ratings.py` — `PanRatings`**: rate a pan, change or withdraw your own rating (anyone
  else's is reported as missing); every change of stars reports `PanRated`.
- **`pans.py` — `Pans`**: rename a pan, or delete it with its ratings (reports `PanDeleted`, so
  revocable achievements judge again); the XP it earned stays with its author, whose membership remembers when
  (`last_pan_deleted_at`, for trades).
- **`pan_photos.py` — `PanPhotos`**: a pan's photo, one at most: add or replace it, remove it (in a closed
  session too, the one exception to `refuse_if_closed`), and the file its address serves. The only writer of
  `pan_photo`, whose bytes only serving one reads; pans carry its address (`Pan.photo_key`).
- **`clean_picture.py` — `clean_picture`, `clean_jpeg`**: an uploaded JPEG, PNG or WebP without what is made for
  metadata (place, time, previews, whatever follows it), or `NotAPicture` (ADR 0015, 0017). How a profile
  picture is turned stays, and its colour profile, made anew by `colour_profile.py`. No pan photo or profile
  picture is stored without it; `ProfilePictures.clean_stored` cleans older ones at startup and leaves those
  it can't with `is_clean` false.
- **`preparation_types.py` — `PreparationTypes`**: add a session's own preparation type or a
  default one, and delete a session's own; the defaults stay.
- **`ingredient_catalog.py`, `profile_pictures.py`, `user_stats.py`**: ingredient changes (each through
  `settle_check`, a file's through `settle_import`) and
  imports (with their achievement facts), pictures added or generated (behind the `ImageGenerator`
  seam; only for a level the user reached) and the candidate generation starts from, profile statistics. Routes map their errors
  in `raises=`.

### Frontend (`front/src/`)

| Path | Role |
|---|---|
| `api/generated/` | orval output from `back/openapi.json`: endpoint functions, SWR hooks, key getters, DTO types. Never edit; `npm run gen:api`. |
| `lib/api/transport.ts`, `orvalMutator.ts` | The seam: generated code calls the mutator, which calls `transport()`. Auth hooks are registered by `AuthSlice`. |
| `lib/api/changes.ts` | Cache invalidation: callers `report` what happened (`panRolled`, `panRated`, …), never which keys to refetch; it refetches what the change alters and tells listeners (`onChange`, e.g. `usePanPages`). |
| `lib/api/useChange.ts` | A change the user makes from a view: `run` it with its texts and it says how it went (the backend's error code before the caller's fallback, per-status texts where they say more), logs what the transport didn't, and keeps `pending`. Views never write their own `.catch` toast. |
| `lib/api/swrHooks.ts` | SWR retry policy: quick retries, and after the tenth failure a polled request goes on at its interval while any other gives up. |
| `model/diet.ts` (the one list of allergens and categories), `model/traits.ts`, `features/ingredients/ingredientDraft.ts`, `features/ingredients/allergenReview.ts`, `model/levelProgress.ts`, `model/permissions.ts`, `model/cardFrames.ts`, `shared/PanCard/panFrame.ts`, `features/generation/rollSession.ts`, `features/generation/applyRollOutcome.ts`, `features/generation/round.ts`, `features/generation/servedPan.ts`, `features/rating/ratePan.ts`, `features/recap/recapImageLayout.ts`, `features/ingredients/ingredientCatalog.ts`, `features/ingredients/preparationTypes.ts`, `features/history/usePanPages.ts`, `features/history/deleteOwnPan.ts`, `features/history/panPhoto.ts`, `features/history/photoFile.ts`, `features/dashboard/dashboardScope.ts`, `features/dashboard/panCelebration.ts`, `features/settings/ingredientImport.ts`, `features/settings/eventConfigEditor.ts`, `features/settings/parties.ts`, `shared/EventDisplay/sessionEvents.ts`, `shared/XpNotification/xpNotificationTimeline.ts`, `shared/myAccount.ts`, `shared/myProfilePicture.ts`, `shared/imageGeneration.ts`, `tokenRefresh.ts` | Hand-written domain logic over the generated types. |
| `palette.ts` | The Melt palette, light and dark, for antd's theme (`AppTheme.tsx`) and the recap's image. |
| `features/recap/recapImage.ts`, `shared/sharedFile.ts` | The recap as a PNG, or a JPEG once it shows photos: `recapImageLayout.ts` decides what it says and where, without a canvas, `recapImage.ts` loads the fonts and photos, waiting for neither forever, and paints it (always light); with photos `RecapImageButtons` asks for the recap anew first, so a removed one never goes out; `lib/whenIdle.ts` puts drawing it ahead off until the browser is idle; `sharedFile.ts` saves or shares a file. |
| `features/`, `shared/` | Feature views and shared components. `shared/` never imports `features/`. |
| `AuthSlice.ts`, `AppSlice.ts` | Zustand stores (signed-in user, XP notification and page width). The auth store is the one copy of the signed-in user (nothing caches `/auth/me`); `logout` also drops the SWR cache. |
| `shared/currentSession.tsx` | The current session: the one the URL names, from the cached list of active sessions, which `report` refetches; `SessionLayout` resolves it and the views under it read it with `useCurrentSession()` (never null there). Creating, reactivating, renaming and closing a session go through `sessionLifecycle`, which reports them. |
| `i18n.ts` | Translations; the language last shown is kept in `localStorage`, and `followUserLanguage()` (started in `index.tsx`) switches to the signed-in user's. |
| `lib/language.ts`, `locales/` | Every user-visible text is a key in both `locales/{de,en}` (no `|| "fallback"`; `locales/translations.test.ts` checks), dates go through `formatDate`/`formatDateTime` and numbers through `formatNumber`/`formatRating` (antd `Statistic`: `numberFormatter`), and antd's own texts follow the language via `AntdLocale`. The backend sends identifiers, not text: achievements by `key` (`shared/achievementText.ts`), events by `event_type` and `data` (`eventMessage`), errors by `code` (`failureMessage` in `lib/api/failedRequest.ts`); the test checks every identifier the generated client lists. |

A roll returns a `RollOutcomeDto` (pan + reward + achievements + events). Views roll through
`useRollSession` (`features/generation/rollSession.ts`: roll, reveal, rate, level-up picture), which
applies it with `applyRollOutcome`, never by refetching the user and diffing XP, and shows its XP
notification (`celebrateRoll`) once the roll is over, so it never covers the result. A pan from a round opens there
too (`serve`), from the address `/<session>/generate?pan=<id>` its notice leads to. It says why a
roll or a rating failed itself, and `RollSessionModals` shows its result and the level-up picture.

## Commits

**Subject only, by default.** One line, imperative, no ticket prefix. Most commits need no body.

**A body, when the subject can't carry it, is a comma-separated list of short labels** — the
areas touched, a few words each. Not sentences, no rationale, no before/after narrative:

```
Deepen pan roll and achievements

Pan roll module, Achievement facts, Read-only achievement list, App test harness
```

**Never add a `Co-Authored-By:` trailer** or any other authorship/tool attribution.

`dev` is where development happens: commit there, or on a feature branch off it that merges
back into `dev`. `master` gets only releases, through `deploy/release.sh`; never commit to it
directly. A release is a tag `<year>.<release>[<patch>]` (`2026.01`, `2026.02`, a fix `2026.02a`;
the release number restarts at 01 each year), made by the script, never by hand.

## Commands

Run from the repo root unless noted. The venv is `venv/`; it has drifted from
`requirements.txt` before — rebuild it (`pip install -r requirements-dev.txt`: the runtime
requirements plus ruff, mypy, coverage and stubs) if imports fail. Dev-only tools go in `requirements-dev.txt`.

```bash
venv/bin/python -m unittest discover -s back/test -t .     # whole backend suite
venv/bin/coverage run -m unittest discover -s back/test -t . && venv/bin/coverage report   # with coverage; fails below `fail_under` (pyproject.toml), as in CI
venv/bin/python -m unittest back.test.integration.test_pan_roll   # one module
venv/bin/mypy                                              # type check: back/src strict, back/test bodies (pyproject.toml)
venv/bin/ruff check --fix && venv/bin/ruff format           # lint (autofix what it can) and format the backend
venv/bin/python -m back.src.dev                            # dev server for `npm start`: Flask debug + reload, 127.0.0.1:8081
./dev.sh                                                   # both dev servers in one terminal (admin/admin on a new database); Ctrl-C stops both
venv/bin/python -m back.src.main                           # production server (waitress); needs RACLOTTO_JWT_SECRET
venv/bin/alembic current                                   # revision of instance/raclotto.db (RACLOTTO_DATABASE_URL overrides)
venv/bin/python -m back.src.backup DEST                    # consistent copy of the database while it runs; `-` for stdout
deploy/release.sh                                          # dev → master, tagged as the next release; --patch [BRANCH] for a letter

cd front && npx vitest run <path>        # one test file — the edit loop
cd front && npx vitest run               # whole frontend suite
cd front && npm run test:coverage        # with coverage; fails below `coverage.thresholds` (vite.config.ts), as in CI
cd front && npx tsc -b                  # type check: src (tsconfig.app.json), tool configs (tsconfig.node.json)
cd front && npm run test:e2e             # Playwright against the production server and build (E2E_CHANNEL=chrome: installed Chrome)
cd front && npm start                    # Vite dev server: https://localhost:3001, proxies /api to 8081
cd front && npm run gen:api              # back/openapi.json + api/generated/ from the DTOs
cd front && npm run gen:api:check        # regenerate and fail on drift
venv/bin/python -m back.test.export_wire_fixtures   # rewrite lib/api/__fixtures__/backendResponses.ts
cd front && npm run build                # production bundle in front/build/ (ignored by git)
cd front && npm run build:static         # the same into ../static/, where the backend serves it (ignored by git)
```

`npm run lint` (ESLint 10, flat config in `eslint.config.mjs`: the recommended type-checked sets of
`typescript-eslint` and `@eslint-react`, plus `jsx-a11y`) covers `front/` except the generated client,
with `--max-warnings 0`; CI runs it, so a warning fails the build. A deliberate exception gets a
one-line `eslint-disable-next-line <rule> -- <why>`, never a file- or rule-wide disable. TypeScript
stays on 6: TS 7's native compiler has no JS API yet, which `@typescript-eslint` needs.

`npm run lint:css` (Stylelint, `stylelint.config.mjs`: `stylelint-config-standard`) covers `front/src/**/*.css`,
also with `--max-warnings 0`: colours, font sizes and radii come from antd's `--ant-*` or the app's
`--rc-*` scales in `src/tokens.css`, the only file with colour literals; no `!important`; `.ant-*`
selectors only in `src/antd.css`. A deliberate exception gets
`/* stylelint-disable-next-line <rule> -- <why> */`.

`ruff` (config in `pyproject.toml`) lints and formats all Python; CI runs `ruff check` and
`ruff format --check`. A deliberate exception gets `# noqa: <code>  # <why>` on its line. Commits
that only reformat go into `.git-blame-ignore-revs`.

## Configuration

Read from the environment (and a git-ignored `.env`; `.env.example` documents every variable) by
`production_config` / `development_config` in `driver/config.py`, nowhere else. Both servers
migrate `instance/raclotto.db` under the working directory unless `RACLOTTO_DATABASE_URL` says
otherwise; run them from the repo root.

| Variable | Default | |
|---|---|---|
| `RACLOTTO_JWT_SECRET` | — | Required in production: ≥ 32 bytes, not a value that was in source. Dev ignores it. |
| `RACLOTTO_DATABASE_URL` | `sqlite:///raclotto.db` | `alembic` reads it too, but not from `.env`; give SQLite an absolute path so both open the same file. |
| `RACLOTTO_ADMIN_PASSWORD` | — | Creates user `admin` only when no admin exists, whatever their name; never changes an existing user. |
| `RACLOTTO_HOST`, `RACLOTTO_PORT` | `127.0.0.1`, `8081` | Production listen address. The dev server always binds 127.0.0.1. |
| `RACLOTTO_TIMEZONE` | `Europe/Berlin` | The server's clock (`driver/clock.py`): stored times are naive in it, response DTOs send them with its offset (`Timestamp`). |
| `RACLOTTO_LOG_FILE` | `raclotto-api.log` | App log; a relative path is under the instance folder (`instance/raclotto-api.log`). Starts a new file at 5 MB and keeps three old ones. Test and in-memory configs write no log file. |
| `RACLOTTO_TRUSTED_PROXY` | — | The reverse proxy whose `X-Forwarded-For/-Proto/-Host` waitress believes (`127.0.0.1`, or `*` in compose). |
| `GOOGLE_GENAI_API_KEY` | — | Image generation; unavailable without it. |

`RACLOTTO_DOMAIN` and `RACLOTTO_IMAGE` are read only by `compose.yaml`.

## Deployment

The README has the operator steps. The pieces:

- **Docker (the main route):** `Dockerfile` builds the frontend in a Node stage and copies the
  build into `static/` of a Python image that runs `back.src.main`, healthchecked on
  `GET /api/health`. `compose.yaml` runs it with the `data` volume at `/app/instance` behind Caddy
  (`deploy/Caddyfile`). `.dockerignore` is an allowlist: a new top-level path the app needs at
  runtime has to be added there.
- **Without Docker (the alternative):** systemd runs `back.src.main` from a checkout
  (`deploy/raclotto.service`); `deploy/update.sh` pulls, installs, builds the frontend into
  `static/` (`npm run build:static`) and restarts. Keep both routes working when deployment changes.
- `static/` is build output, ignored by git. Never commit a frontend build.
- **Versions** (`back/src/version.py`): the numbering, and the running app's version, read from the
  `VERSION` file the build writes (ignored by git; the Docker build arg, or `git describe` in
  `deploy/update.sh`) and reported by `/api/health`. Without the file it is `dev`.
- Base images are pinned by tag and digest, like the actions; bump both together.

## CI

`.github/workflows/ci.yml` runs on pushes to `dev`, release tags, pull requests and by hand
(`workflow_dispatch`): `ruff`, the backend suite, `venv/bin/mypy`, `tsc`, `npm run lint`, `npm run lint:css`, Vitest, the
production build (which type-checks first), `npm run gen:api:check` and the Playwright suite. A push to
`master` alone runs nothing; its release tag does. Python and Node versions come from
`.python-version` and `front/.nvmrc`; actions are pinned to commit SHAs. After those pass, for a
release tag or a manual run only, the `image` job builds the Docker image and smoke-tests it
(healthy, serves the index, `/api/health` reports the version). For a release tag it checks the tag
is a version on `master`, pushes `ghcr.io/mtunix/raclotto:<version>` and `:latest`, and creates the
GitHub release; a manual run (`gh workflow run ci.yml --ref dev`) only builds and tests a `dev`
image, the check to run after changing the `Dockerfile`, `.dockerignore` or `requirements.txt`. With
`-f update_screenshots=true` it instead commits new screenshot baselines to the branch (below).

Dependabot (`.github/dependabot.yml`) opens weekly update PRs against `dev` for actions, base
images (patch and digest only), pip and npm; Node, Python and TypeScript major lines move by hand.

## Verify what you changed, not the whole repo

| Changed only | Loop with |
|---|---|
| `back/` | the touched test module, then the whole backend suite, then `venv/bin/mypy` and `ruff` |
| `front/src/` | `npx vitest run <path>`, then `npx tsc -b`, then the whole frontend suite; `npm run lint:css` after CSS changes |
| both sides | the two rows above; also check the wire contract (below) |

- **Narrowest first.** A single test module before its suite.
- **The sides are independent.** A `back/`-only change can't break the frontend's tests,
  except through the wire format.
- **Wire contract.** Change the DTO → `npm run gen:api` → fix the call sites `tsc` points at →
  rerun `export_wire_fixtures`. The generated files and `back/openapi.json` change only through
  regeneration; call sites use the generated types as they are, no casts.

## Testing

- **Backend:** `unittest`. Pure logic gets a plain `TestCase` (`test/unit/`). Anything
  touching the DB or routes subclasses `AppTest` from `back/test/support.py` (`test/integration/`):
  real app, in-memory SQLite, fresh schema and default data per test, builders
  (`make_user`, `make_session`, `make_ingredient`, `make_pan`, `make_invite`),
  `self.call(method, path, user, body=, query=)` for plain-JSON requests, `recorded_writes()` to
  assert what reached the database. A test in which a GET writes, or leaves changes in the session, fails,
  and a new GET route needs an address that answers 200 in `test_reads_do_not_write.py`.
- **Contract tests** (`test/integration/test_openapi.py`): the committed spec matches the code
  (drift), and every routed endpoint appears in the spec.
- **Frontend:** Vitest (jest-style globals, `vi.*`). Call the generated functions against `FakeTransport` (`setTransport(fake)`,
  `fake.on(...)`, `fake.last(...)`) with fixtures from `lib/api/__fixtures__/backendResponses.ts`,
  not by mocking axios or modules. Every test starts with an empty `FakeTransport` and fails on a
  `console.error` it didn't silence (`vi.spyOn(console, 'error').mockImplementation(() => {})`).
  Views render in a data router through `renderRoutes` / `renderRoute` (`src/testUtils.tsx`) and set
  the Zustand stores with `setState`.
- **End-to-end:** Playwright in `front/e2e/`, against `back.src.main` serving the production build on
  port 8091 with a throwaway database and a generated admin password (`playwright.config.ts`), never a
  dev server. `support.ts`: `t(key)` for UI text (the app runs in German), `createSession`,
  `addIngredients(page, session, PANTRY)` to seed through the API; every test fails on a page error or
  a console error it didn't allow (`test.use({ allowedConsoleErrors })`). Each test makes its own session.
- **Screenshots** (`e2e/screenshots.spec.ts`): the key screens, phone (touch) and desktop, light and dark,
  seeded with fixed names and hand-picked pans; dates (`<time>`), join codes and rolled names are masked.
  The baselines in `e2e/__screenshots__/` are Playwright's Chromium on CI: after a deliberate change to
  the look, run `gh workflow run ci.yml --ref <branch> -f update_screenshots=true`, which commits the
  new ones to that branch (and starts no CI run of its own). Other browsers skip the spec; to check a refactor locally, point `E2E_SCREENSHOT_DIR` at a
  folder, run once with `--update-snapshots` before the change and once without after it.
- **Test at the closest seam.** A domain rule is tested at its module (`interactor/`, or the
  frontend's domain module); a route test keeps only what the route owns (auth, DTO validation, error
  kind → status and `code`, response shape, throttling), and a view test what the view shows and
  sends. End-to-end tests prove only what no closer seam can: the production build and its serving,
  browser layout and APIs, and one journey per core flow (roll, guest join). A test that a closer
  seam can carry moves there.
- **Test through the module's interface.** Swap collaborators through constructor arguments
  (`PanRoll(rng=..., achievements=...)`, `Achievements(evaluators=...)`), not `patch`.
- **Regression tests must be seen red before green.** Revert the fix, confirm the new test
  fails for the right reason, restore the fix, confirm it passes.

## Writing comments

Write comments the way a colleague would leave them: one line, to the point, only where the
code can't say it itself. Match the comment density of the file you're in.

**A comment earns its place when it explains *why*.** A non-obvious constraint, a workaround,
an ordering that matters, a deliberate deviation. Never restate *what* the line does.

**Delete on sight:**

- Restatements — `# increment the counter`, `// set loading to true`.
- Section banners — `# ---- helpers ----`, `// State`, `// Handlers`.
- Narration of your own edit — `# changed this to fix the filter bug`, `// new`.
- Multi-line rationale essays. A module docstring may explain the module's concept; anything
  longer belongs in a doc, not a comment.
- Ceremonial docstrings that repeat the signature, `:param:`/`:return:` blocks restating
  annotations.

**Tone:** plain and declarative. No hedging, no "note that", no exclamation marks.

## Conventions

- **Types:** annotate Python signatures; strict TypeScript, no `any` (use `unknown` + guards).
  `venv/bin/mypy` stays clean under `strict`; a needed ignore names its error code and why
  (`# type: ignore[code]  # reason`).
- **Models** subclass `Base` (`driver/database.py`) and declare columns as
  `name: Mapped[T] = mapped_column(...)`: `Mapped[T | None]` makes the column nullable, so the
  annotation is the schema; relationships are `Mapped[list[X]]` / `Mapped[X | None]`.
- **Nothing slow inside a transaction.** On a SQLite file a transaction begins with `BEGIN IMMEDIATE`
  (ADR 0007), so a request that may write holds the database's one write lock from its first query to its
  commit: call `commit_before_slow_work()` before calling out (image model, network) or doing slow work.
  Only GET, HEAD and pictures begin with a plain `BEGIN`, through `begin_reading()` (ADR 0012), and run
  beside a write; code that doesn't ask for it gets the lock.
- **SQLite enforces foreign keys** (ADR 0009): a delete declares what happens to the rows that reference
  it (a cascade or `back_populates` relationship on the model), or the request ends in a 409.
- **React Compiler 1.x skips** a component or hook with `try/finally`, or a conditional, `&&`/`||`
  or `?.` inside `try/catch`: write the request as a promise chain (`.then/.catch/.finally`).
  Memoize by hand only where identity matters (an effect's dependency, a value compared by identity).
- **Restyling antd:** its styles sit in the `antd` cascade layer (`StyleProvider layer` in `AppTheme.tsx`,
  order declared in `index.css`), so the app's unlayered CSS wins by its own class alone. Theme first
  (tokens, component tokens), then a class through `className` or the semantic `classNames` prop (or
  ConfigProvider's, for every instance), and only what neither reaches in `src/antd.css`.
- **Domain behaviour goes in `interactor/`,** not in route handlers. A route that grows
  business logic is a module waiting to be extracted.
- **Request limits:** a name a user gives (user, session, pan, ingredient, preparation type) is `Name`
  (`dto/base.py`, 100 characters) in request DTOs only, so stored longer names still answer; colors are
  `Color` and uploaded pictures `UploadedPicture` (`dto/user.py`). The frontend's name inputs take
  `maxLength={MAX_NAME_LENGTH}` (`model/limits.ts`).
- **Ingredient categories** (meat/vegetarian/vegan/fish) are mutually exclusive on an
  ingredient; on a user they are a hierarchy. `Diet` is the only translation between the two.
- **Responses** are the DTO as plain JSON, snake_case fields, int ids, ISO datetimes. Lists are
  `list[XDto]`; pages are `*PageDto` (`items, total, limit, offset, has_more`). Roll endpoints
  return `RollOutcomeDto` (`pan`, `reward`, `achievements`, `events`).

## Agent skills

### Issue tracker

GitHub Issues on `mtunix/Raclotto`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
