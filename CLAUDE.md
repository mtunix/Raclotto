# Raclotto

Raclette lottery: people at one table join a session, roll pans of random ingredients, rate them, and
earn XP, levels and achievements. Two apps in one repo, shipped as one Docker image.

**Before you work below `back/`, read `back/CLAUDE.md`; below `front/`, `front/CLAUDE.md`.** Claude Code
loads them by itself once it opens a file there; any other agent has to open them.

| Path | What's there |
|---|---|
| `back/` | Python 3.14, Flask, SQLAlchemy 2, SQLite: `src/`, `migrations/` (Alembic), `test/` |
| `front/` | React 19, TypeScript, Zustand and SWR, antd, Vite: `src/`, `e2e/` (Playwright) |
| `GLOSSARY.md` | What the domain's words mean and which code carries them; use them in names, tests and issues |
| `docs/adr/` | Decisions that would surprise a reader; `docs/adr/README.md` lists them. Read those your change touches. Changing one takes a new record |
| `docs/operations.md` | CI, releases, Docker and systemd, dependency updates: read it before touching `.github/`, `deploy/`, `Dockerfile`, `compose.yaml` or requirements |
| `README.md` | Steps for whoever runs or develops the app |

Module docstrings are the reference. Read the module you are changing before inferring patterns from
its neighbours, and say in its docstring what a caller has to know; these guides hold only the rules.

## Rules nobody may break

- **People with allergies rely on this app.** `Diet` (`back/src/interactor/diet.py`) alone decides what
  somebody may eat. Ask it; never re-implement its check, not in SQL and not in the browser
  (ADR 0001, 0014, 0016). Never write "safe" or "free of": the app knows only what somebody entered.
- **The repository is public.** No real names, addresses, machine paths, tokens or data from a real
  evening, neither in code and tests nor in commits and issues.
- **Generated files change only by regenerating:** `back/openapi.json` and `front/src/api/generated/`
  by `cd front && npm run gen:api`, then `front/src/lib/api/__fixtures__/backendResponses.ts` by
  `venv/bin/python -m back.test.export_wire_fixtures`.
- **Commit on `dev`** or on a feature branch off it that merges back into `dev`. Never commit to
  `master`: releases get there through `deploy/release.sh`, which also makes the tag.
- **Never add a `Co-Authored-By:` trailer** or any other attribution to an author or tool.

## Commits

Subject only, by default: one line, imperative, no ticket prefix. When the subject can't carry it, a
body that is a comma-separated list of short labels, the areas touched. No sentences, no rationale:

```
Deepen pan roll and achievements

Pan roll module, Achievement facts, Read-only achievement list, App test harness
```

## Commands

From the repo root:

```bash
./setup.sh            # installs what venv/ and front/node_modules lack; does nothing when they are current
./check.sh            # the checks of CI that your changes since origin/dev can break; the last line is the verdict
./dev.sh --demo       # both servers with a demo evening in instance/demo.db, for this machine only
venv/bin/python -m unittest back.test.integration.test_pan_roll    # one backend test module
cd front && npx vitest run src/model/diet.test.ts                  # one frontend test file
```

- `./setup.sh`: `--quiet` says only what it installs, `--check` installs nothing and fails if something is
  due, `--browser` also gets the Chromium for the end-to-end tests.
- `./check.sh`: `--all` runs everything, `--workers N` limits its processes (default: half the cores). It
  counts uncommitted changes and changes no file. Read the verdict to its end: it names what did not run.
- `./dev.sh` without `--demo` serves your own database, with `admin` / `admin` if that is new.

**Verify what you changed, not the whole repo.** Loop on the narrowest test, then run `./check.sh` once
before you commit. The two sides can break each other only through the wire format.

## On both sides

- **Wire contract.** Change the DTO, regenerate the client, fix the call sites `tsc` points at, rewrite
  the fixtures. Call sites use the generated types as they are, without casts.
- **Domain behaviour lives in domain modules:** `back/src/interactor/`, and the frontend's modules
  without a view. A route or a view that grows a rule is a module waiting to be extracted.
- **Test at the closest seam,** through the module's interface. A rule is tested at its module; a route's
  test covers only what the route owns, a view's what it shows and sends, an end-to-end test only what
  no closer seam can prove.
- **A regression test must be seen red before green:** revert the fix, see the test fail for the right
  reason, restore it.
- **An exception to a lint, type or style rule** is for one line and says why, never for a file or a rule.
- **Everything the user sees is translated by the frontend.** The backend sends identifiers.

## Comments

One line, to the point, only where the code can't say it itself, as dense as the file around it. A
comment says **why**: a constraint, a workaround, an order that matters, a deliberate deviation.

Delete on sight: restatements (`# increment the counter`), section banners (`# ---- helpers ----`),
narration of your own edit (`# changed this to fix the filter`), rationale essays, docstrings that
repeat the signature, `:param:` blocks. A module docstring may explain the module's concept; anything
longer belongs in `docs/`. Tone: plain and declarative, no hedging, no "note that", no exclamation marks.

## Claude Code

Start it at the repository's root: only there it reads `.claude/settings.json`. That allows the checks above
without asking, and its hooks install what a new checkout lacks, in the background, format each Python file
you edit and refuse edits of generated files.

## Agent skills

- **Recipes,** to follow step by step: `.claude/skills/<name>/SKILL.md` with `add-achievement`,
  `add-session-event`, `change-endpoint` or `change-schema` for the name.
- **Issue tracker:** GitHub Issues on `mtunix/Raclotto`, via `gh`: `docs/agents/issue-tracker.md`.
- **Triage labels:** the five default ones: `docs/agents/triage-labels.md`.
- **Domain docs:** one `GLOSSARY.md` and `docs/adr/`: `docs/agents/domain.md`.

These guides are checked: `back/test/unit/test_guides.py` fails when one names a path, module, script
or ADR that doesn't exist, or when this file reaches 8,000 bytes.
