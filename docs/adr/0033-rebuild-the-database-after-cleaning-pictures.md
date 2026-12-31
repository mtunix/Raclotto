# Rebuild the database after cleaning pictures

- Status: accepted
- Date: 2026-12-31

## Context

0017 cleans the stored profile pictures at the app's start and had SQLite overwrite what that frees
(`PRAGMA secure_delete`), so that the old bytes, with where a photo was taken, leave the database file. They don't
always: where a shorter value replaces a long one, about a page of the old one can stay in the file. That happens with
SQLite 3.45 and 3.53 alike. The test for it failed on one machine and passed on CI; why it passed there isn't known.

## Decision

- **After cleaning, the file is rebuilt with `VACUUM`,** which copies only what is in use. It also drops pages freed long
  before.
- **Each cleaned picture marks the rebuild as due in its own transaction,** in SQLite's `user_version`, and the rebuild
  takes the mark away. So a start that is stopped in between, or finds the disk full, leaves it to the next one.
- **The WAL file is emptied after that, at every start,** as before.

Rejected: a rebuild at every start, which writes the whole file for nothing; overwriting a picture with as many other
bytes first, which rests on how SQLite happens to store a value of the same length.

## Consequences

- The start that cleans pictures writes the database once more, and needs up to twice its size as free
  space meanwhile.
- Nothing else may use `user_version`.
- What is deleted later, such as a pan's photo, isn't covered: its bytes stay until SQLite uses the page again.
