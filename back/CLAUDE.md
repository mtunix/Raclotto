# Backend

Flask 3.1, SQLAlchemy 2 and SQLite on Python 3.14. The rules first, then a map; a module's docstring
says the rest. Paths here are below `back/src/`, or start at `back/`.

## Layers

`api/` > `dto/` > `interactor/` > `repository/` > `entity/` > the driver's database and clock. A layer imports
only what lies below it.

- **Routes** (`api/*_api.py`) take DTOs, call a module and return a DTO. A rule that shows up in a route
  belongs in `interactor/`.
- **Repositories** are queries over the global `db.session`, thin on purpose.
- **DTOs:** one canonical DTO per resource (`PanDto`, `LevelDto`, …).

`back/test/unit/test_architecture.py` holds the source to these rules and to the ones marked † below.
Its messages say what to do instead. `BROKEN_TODAY` there lists the places that break a rule now:
repair one and take it out, never add one.

## Rules with one owner

Ask the owner; never decide the same thing somewhere else.

- **What somebody may eat: `Diet`** †. On an ingredient the categories exclude each other and an allergen
  flag means "contains"; on a user they are a hierarchy and a flag means "tolerates". `Diet` is the only
  translation. Whoever avoids an allergen gets only ingredients somebody checked.
- **Which ingredients a roll may draw: `Drawable`.** Never filter ingredients for drawing anywhere else.
- **Who may change what: `Permissions`** †, asked by the route inside `with guarded():` (`api/guard.py`),
  which turns `Forbidden` into a 403. Never compare owners in a route. The modules don't check either.
- **Whether a session takes changes: `refuse_if_closed`** (`interactor/sessions.py`). Every module that changes
  what happens in a session asks it first. The one exception is removing a pan's photo.
- **Every rolled or hand-picked pan: `PanRoll`.**
- **A pan's photo: `PanPhotos`** †. No picture is stored that `clean_picture` or `clean_jpeg` hasn't been
  through. DTOs carry a picture's address, never the picture (ADR 0010).
- **Settings: `driver/config.py`** † reads the environment and `.env`; `.env.example` documents every variable.
  Known exceptions: the image model's key (`interactor/profile_pictures.py`, in `BROKEN_TODAY`) and the
  `alembic` command (`back/migrations/env.py`), which doesn't read `.env`.
- **What an achievement asks for: its evaluator** †, which never queries and isn't singled out by key or
  title elsewhere (ADR 0002).

## Transactions

- **One per request** (ADR 0008) †. The endpoint commits after the handler returns and rolls back if it
  raises; handlers, modules and repositories only flush. Commits outside a request are those at startup
  (`driver/seeding.py`, `ProfilePictures.clean_stored`) and in `demo.py`.
- **A GET or HEAD only reads** (ADR 0012) and is always rolled back. Whatever writes goes in another method.
- **Nothing slow inside a transaction** (ADR 0007). It holds the database's one write lock from its first
  query to its commit: call `commit_before_slow_work()` before calling the image model or doing slow work.
  Only `begin_reading()` begins one that takes no lock.
- **Everything goes through `db.session`** † (ADR 0013). A write past it, by `db.engine` or another process,
  goes unseen by the revision, and open screens keep the old answer.
- **SQLite enforces foreign keys** (ADR 0009): a delete declares what happens to the rows that reference it,
  by a cascade or a `back_populates` relationship on the model, or the request ends in a 409.

## Endpoints

`BaseApi.endpoint(route, methods, query=, body=, response=, status=, raises=, errors=, operation_id=, revalidated=)`:

- Declares `response=XDto` / `list[XDto]`, or `status=204`; the handler returns exactly that. It gets `query=` /
  `body=` as validated DTOs and path parameters as plain arguments.
- `raises=` maps the module errors the handler lets through to an `ErrorSpec`, an error with kinds (a nested
  `Kind` enum) kind by kind. One left out is an unexpected, logged 500. Catch a module error only for a side
  effect (the login throttle), and raise it again.
- `errors=` lists the statuses the handler and its callees raise as `ApiError` themselves (`found`'s 404,
  `guarded`'s 403, 409 for a closed session). 400 and 401 are implied. 413 (a body over
  `MAX_CONTENT_LENGTH`), 406 and 415 come from the machinery and aren't listed in the spec.
- `revalidated=True` marks a polled GET behind `@require_auth` (ADR 0013): it answers 304 without running the
  handler. Only for an answer that depends on nothing but the address, the database, the signed-in user and
  the date: no clock time, configuration or in-memory state.
- `operation_id` names the generated client function (`rollPan`); unique across the app.
- Answers are plain JSON: snake_case fields, int ids, ISO datetimes with the server's offset (`Timestamp`).
  Lists are `list[XDto]`, pages `*PageDto` (`items, total, limit, offset, has_more`).
- An error's `code` (`ApiErrorCode`, `dto/base.py`) is what the frontend translates; `title` and `detail` are
  English, for logs and API users.
- A name a user gives is `Name` (`dto/base.py`, at most 100 characters), in request DTOs only, so that longer
  ones stored earlier still answer; colours are `Color`, uploaded pictures `UploadedPicture` (`dto/user.py`).

## Schema

A change ships with an Alembic revision. The app migrates its database at startup (`driver/migrations.py`,
ADR 0004): it creates and stamps a new one, copies an existing file to `backups/` beside it before upgrading
(ADR 0011), and refuses to start if a model's column is still missing.

- `venv/bin/alembic revision -m "..."`, with `--autogenerate` against a database at head
  (`RACLOTTO_DATABASE_URL`, an absolute path). The `alembic` command makes no copy; `venv/bin/alembic current`
  says where `instance/raclotto.db` is.
- A revision imports nothing of the app †: freeze the data it needs.
- What the models drop stays in the database, listed in `RETIRED_TABLES` or `RETIRED_COLUMNS`; a NOT NULL
  column gets a server default from the revision.
- One that adds an allergen sets `allergen_notice_due` for every user (ADR 0014).

## Achievements and events

Both react to facts (`interactor/facts.py`) that routes and modules report (ADR 0002).

- An achievement: `AchievementKey`, its seed in `driver/seed_data.py`, an evaluator registered in
  `interactor/achievement_registry.py` (without a rule yet: `UNFINISHED` there), and texts in the frontend. A rule
  reads what an ingredient is from its traits (`Ingredient.counts_as`), never from its allergens or name.
- An event type: an evaluator in `default_evaluators` (`interactor/events.py`), `EventType` in `dto/event.py`, and
  name and message under `events.types.<type>` in the frontend. One that comes by chance subclasses
  `ChanceEvaluator`; one that tells people to hand each other food asks `trade_between`, never a diet itself.

## Conventions

- Annotate every signature; `mypy` is strict. A needed ignore names its error and why:
  `# type: ignore[code]  # reason`, for ruff `# noqa: <code>  # <why>`.
- Models subclass `Base` (`driver/database.py`), columns are `name: Mapped[T] = mapped_column(...)`: the
  annotation is the schema, `Mapped[T | None]` makes it nullable. Relationships are `Mapped[list[X]]`.
- Stored times are naive, in the server's one time zone (`driver/clock.py`).
- `venv/bin/ruff check --fix && venv/bin/ruff format` before a commit. One that only reformats goes into
  `.git-blame-ignore-revs`.
- Dev-only tools go into `requirements-dev.txt`.

## Tests

- `back/test/unit/` holds plain `TestCase`s. What touches the database or a route subclasses `AppTest`
  (`back/test/support.py`) in `back/test/integration/`: the real app, a fresh in-memory database, builders
  (`make_user`, `make_session`, `make_ingredient`, `make_pan`, `make_invite`) and
  `self.call(method, path, user, body=, query=)`.
- `recorded_writes()` and `recorded_statements()` say what reached the database.
- A test fails when a GET in it writes. A new GET route needs an address that answers 200 in
  `back/test/integration/test_reads_do_not_write.py`.
- **Budgets:** `back/test/integration/test_budgets.py` limits the queries and bytes of the hot paths. A new hot
  path or polled GET gets one: `self.cost(...)` for a small and a large evening, then `assert_no_growth` and
  `assert_at_most`.
- `back/test/integration/test_openapi.py` compares the committed spec with the code.
- Swap collaborators through the constructor (`PanRoll(rng=..., achievements=...)`), not `patch`.
- The whole suite: `venv/bin/python -m back.test.parallel --workers N`, with coverage and SQLAlchemy's warnings
  as errors, like CI. A single module run with `unittest` lets those warnings pass.

## Map

| `interactor/` | What it answers |
|---|---|
| `diet.py` | May this person eat this? What does a change do to an ingredient's allergen check? |
| `drawable.py` | Which ingredients of a session can a roll draw, and how many? |
| `pan_roll.py`, `pan_names.py` | What happens when somebody rolls a pan? What is it called? |
| `rounds.py` | How does one person roll for the whole table, at most once? |
| `pans.py`, `pan_ratings.py`, `pan_photos.py` | Rename, delete, rate, photograph a pan |
| `pan_history.py`, `pan_highlights.py` | Which pans, sorted and paged in SQL? What stands out about them? |
| `levels.py`, `card_frames.py` | What XP does a pan earn, which level is that, what does it unlock? |
| `facts.py`, `achievements.py`, `events.py` | What happened, who earned what by it, what is announced? |
| `golden_pan.py`, `cheese_strike.py`, `ingredient_of_the_hour.py` | What does an earlier event change about this roll? |
| `event_evaluators/trades.py` | May these two hand each other food? |
| `accounts.py`, `permissions.py` | Who gets in, and how? Who may change what? |
| `sessions.py`, `parties.py` | A session's life. Which sessions belong together? |
| `session_recap.py`, `stats.py`, `user_stats.py` | What did the evening, the party or the user come to? |
| `ingredient_catalog.py`, `ingredient_names.py`, `ingredient_category.py`, `preparation_types.py` | Change and import a session's catalog; when are two ingredients the same? |
| `clean_picture.py`, `colour_profile.py`, `profile_pictures.py` | Strip an upload of its metadata; store or generate a profile picture |

| Elsewhere | |
|---|---|
| `api/base_api.py`, `api/registry.py`, `api/openapi.py` | The endpoint machinery, the list of APIs, the spec |
| `auth/` | The token, `@require_auth`, and the limits on logins, generated pictures and photos (`auth/throttle.py`, ADR 0005) |
| `driver/app.py` | Startup, the error handlers, the frontend's files, and pictures at `/api/pictures/<key>`, which need no token |
| `driver/seeding.py`, `driver/seed_data.py` | What every start puts into the database |
| `driver/revision.py`, `driver/slow_requests.py` | When a poll has nothing new; one log line per slow request |
| `backup.py`, `demo.py`, `dev.py`, `main.py` | Commands: `venv/bin/python -m back.src.backup DEST`, the demo evening, the two servers |

`venv/bin/python -m back.src.dev` is the API that `npm start` proxies to, on 127.0.0.1:8081.
