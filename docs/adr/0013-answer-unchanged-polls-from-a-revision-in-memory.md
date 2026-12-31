# Answer unchanged polls from a revision in memory

- Status: accepted; whom a tag names extended by [0026](0026-pair-a-screen-by-a-short-code.md)
- Date: 2026-12-23

## Context

Every open screen polls: the dashboard asks for `/stats` every 5 seconds, a session's pages ask for its events
every 10 and for the ingredient of the hour every 30. Most of the time nothing has changed, yet each poll
computed and sent the full answer: 35 statements and 64 kB for the dashboard of a session with 200 pans.

What changes an answer isn't local to a session. Every `/stats` answer holds the all-time leaderboard, so a
roll or a new name anywhere changes it.

## Decision

- The app holds one revision (`back/src/driver/revision.py`), a random name for the database's state. Every
  commit of `db.session` replaces it, and so does a start, so a restart can't repeat an old one. No module has
  to remember it: modules only flush (0008), and the listener hangs on the commit.
- An endpoint declared `revalidated=True` sends a weak `ETag` made of the revision, the user's id and the
  date, with `Cache-Control: private, no-cache`. The browser keeps the answer and asks again with
  `If-None-Match`. A tag that still matches gets an empty 304, and the handler doesn't run.
- `getStats`, `listEvents` and `getIngredientOfTheHour` are declared so. Besides the database and the user,
  only the date changes their answers: a seasonal card frame shows in its season. The ingredient of the hour
  stays until a roll replaces it, and the browser works out relative times. Language and diet are columns of
  the user, and the time zone changes only with a restart.
- The auth guard still runs on every request, before the tags are compared, so a revoked token gets its 401.
- The revision is read before the request's first query and replaced only after a commit is visible. The other
  way round, in either place, an old answer could carry the new revision and stay on the screen until the next
  commit. In this order the worst is one full answer too many, or a change seen one poll late.
- HEAD, which Flask answers with the GET endpoint, behaves the same.
- The frontend doesn't change: the browser hands the page a normal 200 with the kept body. The spec doesn't
  list the 304, like 406 and 415.

Rejected:

- A counter per session: wrong for the leaderboard, parties and all time, and every module would have to know
  which sessions its change touches.
- A counter row in the database: needed if the app ever runs as several processes; until then one more write
  in every commit.
- A hash of the finished answer: saves the bytes, not the work.
- Deriving the state from the newest rows: a rename or changed stars leave no timestamp.
- Server-sent events: each open screen would hold one of the server's four threads.

## Measurements

The parent commit against this change: the server with its four threads, 200 pans, 10 users and 21 events in a
session, on an eight-core machine that other work shared. Runs alternated between the versions, none while a
test suite ran. Each figure is the median over the runs, with the lowest and highest run in brackets.

One client polling with nothing changed, 60 polls of each address, 4 runs each (load average 4 to 29 before a run):

| Poll | | Before | After |
|---|---|---|---|
| `/stats` | statements | 35 | 5 |
| | median ms | 90 (46–107) | 5.0 (3.7–6.8) |
| | body, bytes | 63,789 | 0 |
| events | statements | 8 | 5 |
| | median ms | 9.0 (5.4–12.6) | 5.5 (3.6–7.3) |
| | body, bytes | 4,797 | 0 |
| ingredient of the hour | statements | 9 | 5 |
| | median ms | 9.5 (5.4–10.3) | 4.8 (3.5–6.6) |
| | body, bytes | 321 | 0 |
| all 183 requests | server CPU, s | 5.8 (3.7–6.5) | 0.9 (0.7–1.1) |

The statements include the `BEGIN`; the five left are the auth guard's. A 304's headers take about 180 bytes.

Eight clients while people roll, p50 and p95 in ms (load average 4 to 28):

| Load | Request | | Before | After |
|---|---|---|---|---|
| Evening, ten times faster than life (0012), 6 runs each | stats | p50 | 213 (53–253) | 146 (52–294) |
| | | p95 | 342 (202–357) | 344 (253–477) |
| | events | p50 | 27 (6–33) | 20 (7–24) |
| | | p95 | 82 (13–131) | 52 (37–110) |
| | roll | p50 | 348 (91–448) | 264 (170–336) |
| | | p95 | 954 (300–1134) | 795 (447–1064) |
| The app's own polling pace, a roll about every second, 4 runs each | stats | p50 | 103 (60–255) | 127 (99–165) |
| | events | p50 | 11 (6–26) | 18 (12–29) |
| | roll | p50 | 189 (96–254) | 186 (166–254) |

- **Better:** a dashboard poll that finds nothing new takes about a twentieth of the time, and no body.
- **Inconclusive:** both loads with people rolling; every range overlaps. That is expected: 8 to 22 of about 155
  requests of an evening run were 304s, and none at the app's own pace, where every poll found a change.

So this saves work while a table eats, not while it rolls.

## Consequences

- A write that doesn't go through `db.session` leaves the revision as it is, and browsers keep the old answer
  until the app's next commit, its restart or midnight:
  - Safe: Core statements, bulk updates and raw SQL run through `db.session`; the migration and the seeding, which
    finish before the first request; `back.src.backup`, which only reads.
  - Not safe: a connection of `db.engine`, which nothing uses after startup; `alembic` or `sqlite3` by hand beside
    a running server; a second server process on the same file. Restart the server after such a change.
- The app has to stay one process, as the login throttle (0005) already asks.
- A commit that changed nothing, as signing in makes, costs each open screen one full answer.
- An endpoint may be `revalidated` only while its answer depends on nothing but the address, the database, the
  user and the date. One that shows the time, a setting or something held in memory must not be.
- The browser keeps the last answers after signing out. `private` keeps shared caches out, and the user's id in
  the tag keeps one user's answer from the next one on the same browser.
- A tag counts only for the address it came with, as in HTTP itself; browsers keep it that way. A client that
  sends it to another address gets a 304 there too.
- waitress closes the connection after a 304, since it carries no `Content-Length`: each such poll opens a new
  one, from Caddy or the browser.
- The slow-request log shows such a poll as a 304 with the guard's queries.
