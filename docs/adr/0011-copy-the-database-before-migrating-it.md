# Copy the database before migrating it

- Status: accepted; adds to 0004
- Date: 2026-12-23

## Context

The app migrates its database when it starts (0004) and never downgrades it. A release whose
migration went wrong, or that has to be rolled back, therefore needs a copy from before the update,
and an older version refuses a database at a revision it doesn't know. The README told operators to
restore that copy, but nothing made one.

## Decision

`migrate()` copies an existing SQLite file to `backups/` beside it when it isn't at head, through
SQLite's backup API (`MigrationCopy` in `back/src/backup.py`).

- The copy is taken inside the migration's transaction, before the first revision. The write lock is
  held, so no commit falls between the copy and the migration.
- If the copy can't be made, the app refuses to start and leaves the database as it was. There is no
  setting to skip it: the migration is the step that can't be undone.
- Until just before the commit the copy is a `.partial` file, which the next copy clears away. A
  migration that fails deletes it. Only a process killed between giving the copy its final name and
  the commit leaves a finished copy that belongs to no migration. Both deployments restart a failing
  app forever; without this each attempt would add a copy, and the next good start would delete the
  useful ones.
- The newest three stay, by count, not age. Older ones go only after a migration has committed, and
  only files with exactly the names the app gives.
- The copies are readable only by the app's user: they hold password hashes and emails. So is the
  folder when the app creates it; one that exists keeps its permissions.

## Consequences

- An update with a migration needs free space for the copy and holds the start up while it is taken.
- What users delete stays in the copies until three later migrations have replaced them.
- The copies are on the same disk as the database, so they don't replace a backup kept elsewhere.
- Restoring one loses everything since the update.
- `alembic` on the command line makes no copy; run `python -m back.src.backup` first.
