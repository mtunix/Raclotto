---
name: change-schema
description: Steps for changing Raclotto's database schema with an Alembic revision. Use when a task adds, changes or drops a column or table, or has to convert stored data.
---

# Change the schema

Examples in the history: `56b1ec3` "Add photos to pans" (a table), `82e36b6` "Add golden pans, cheese strikes and
sauce roulette" (a column), `bd463c5` "Keep unchecked ingredients from whoever avoids an allergen" (stored data).

1. **A database at head,** before you touch a model. From the root, with an absolute path to a new file:

   ```bash
   export RACLOTTO_DATABASE_URL=sqlite:////tmp/<name>.db    # again in every new shell
   venv/bin/python -c 'import os; from back.src.dev import create_app; create_app(os.environ)'
   ```

   `venv/bin/alembic upgrade head` can't make one: the first revision expects the tables from before Alembic.
2. **Model** in `back/src/entity/`: `name: Mapped[T] = mapped_column(...)`. A NOT NULL column has both `default=` and
   `server_default=`. A new entity goes into `back/src/entity/__init__.py`. A foreign key says what a delete does, by
   a cascade or `back_populates`.
3. **Revision:** `venv/bin/alembic revision --autogenerate -m "add <what>"` against that database. Without the variable
   it compares with your own. Then rewrite the
   file in `back/migrations/versions/`, after the pattern of `back/migrations/versions/20261224_e5b1d94c7f20_add_golden_pans.py`:
   - Return early where the column or table is there already. An old database without a stamp may have it, and
     `test_migrations.py` starts from such ones.
   - A NOT NULL column gets a `server_default`; SQLite refuses it otherwise.
   - `op.add_column` instead of the generated `batch_alter_table`, which rebuilds the whole table; that is only for
     a changed column or constraint.
   - Freeze the data it needs. It imports nothing of the app.
   - Write the `downgrade`, and a docstring that says what becomes of the rows from before.
   - `venv/bin/ruff check --fix && venv/bin/ruff format`: the generated header fails the lint.
4. **Dropping:** take it out of the model only. It stays in the database, listed in `RETIRED_TABLES` or
   `RETIRED_COLUMNS` in `back/src/driver/migrations.py`; a NOT NULL one gets a server default from a revision, or
   inserts fail.
5. **Test** in `back/test/integration/test_migrations.py` what old rows become.
6. **If an answer carries it:** the skill `change-endpoint`.
7. **Term or decision:** `GLOSSARY.md`, `docs/adr/`.

## Traps

- A new allergen sets `allergen_notice_due` for every user, and nobody from before may count as checked against it
  (ADR 0014).
- The app migrates at startup and copies the file to `backups/` beside it first (ADR 0011). The `alembic` command
  makes no copy: keep it away from a database you need.
- Two branches with a revision each make two heads, and the app doesn't start. Point the later one's
  `down_revision` at the other.

## Done when

- `venv/bin/python -m unittest back.test.integration.test_migrations back.test.unit.test_architecture`
- `./check.sh`
