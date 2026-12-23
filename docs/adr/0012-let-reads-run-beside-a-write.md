# Let reads run beside a write

- Status: accepted; supersedes the rejection of `BEGIN IMMEDIATE` only for requests that write in
  [0007](0007-take-the-sqlite-write-lock-at-the-start-of-every-transaction.md), and what
  [0008](0008-one-transaction-per-request-committed-at-the-endpoint.md) says about a GET's lock and writes
- Date: 2026-12-23

## Context

Every transaction on the database file began with `BEGIN IMMEDIATE` (0007), a GET's too, so a phone
asking for new events waited for whoever was rolling or signing in. SQLite doesn't queue those who
wait: each sleeps, up to 100 ms at a time, and tries again, so an unlucky one waits far longer than
the write takes.

0007 rejected taking the lock only for requests that write, for two reasons. A GET that writes would
fail; since 0008 such a write is lost anyway, so no GET may write. And Python's global lock
serialises the work: that holds for the total work, but not for the waiting.

## Decision

- GET and HEAD requests, and `serve_picture`, begin with a plain `BEGIN`, through `begin_reading()`
  (`back/src/driver/database.py`), which `one_transaction(commit=False)` calls. They take no lock and
  end with a rollback. HEAD, which Flask answers with the GET endpoint, used to commit.
- Every other transaction keeps `BEGIN IMMEDIATE`: writing requests, the startup's migration (whose
  copy needs the lock, 0011) and seeding, scripts. Code that says nothing gets the lock, so forgetting
  the mark costs time, never correctness.
- The mark is an execution option of the one SQLAlchemy connection the transaction runs on. It ends
  with the transaction: not the next request, not what follows `commit_before_slow_work()`, not a
  nested app context.
- No GET may write. The test base `AppTest` fails every test in which a GET or HEAD writes, by
  SQLite's own account of its statements, or leaves changes in the session, and
  `test_reads_do_not_write.py` calls every GET route on its success path and fails for a new route
  it doesn't know.

Rejected:

- A plain `BEGIN` for everything: a transaction that reads and then writes fails at once when another
  has committed in between (0007).
- `PRAGMA query_only` for reads, which would refuse a write in production too: it stays on the pooled
  connection and then refuses the next `BEGIN IMMEDIATE`.
- Asking for the request's method in the begin event: it ties the driver to Flask's request, and a
  transaction that a GET opens for another purpose would lose the lock without saying so.
- A second engine or session for reads: the signed-in user would belong to the wrong one.

## Measurements

`65674c9` against this change; the commit between them only changes how the admin is seeded. The
server with its four threads, 200 pans, 10 users, eight clients in four processes on the same
eight-core machine, which other work shared (load average 0.4 to 6.7 before a run). Runs alternated
between the versions; a pair during which a test suite started was thrown away, as was a first
evening pair, run before anything checked for one (load average 10.0 and 8.8; the roll's 95th
percentile went from 375 to 525 ms). Each figure is the median over the runs of that run's median,
95th percentile or maximum, in ms, with the lowest and highest run in brackets. No request failed.

The app's real pace was measured apart from the rest, on a busier machine: load average 4.8 to 15.9,
with a test suite running at the end of every run.

| Load | Request | | Before | After |
|---|---|---|---|---|
| Real polling pace, 4 runs each | events | p50 | 15 (12–34) | 19 (16–22) |
| | | p95 | 203 (146–347) | 42 (40–48) |
| | stats | p50 | 122 (103–163) | 142 (120–174) |
| | | max | 342 (284–473) | 257 (232–323) |
| | pan list | p95 | 43 (35–54) | 63 (48–68) |
| | roll | p50 | 199 (191–237) | 217 (210–229) |
| | | p95 | 277 (260–300) | 320 (281–331) |
| | rating | p95 | 121 (98–156) | 126 (114–146) |
| | server CPU | s | 11.8 (11.6–12.0) | 11.8 (11.6–12.0) |

Two screens ask for stats and events and five phones for events, each every five seconds, while one
person rolls, rates and lists pans one after another, for 20 seconds.

| Load | Request | | Before | After |
|---|---|---|---|---|
| Evening, 6 runs each | events | p50 | 6 (5–7) | 5 (5–7) |
| | | p95 | 136 (61–236) | 12 (9–20) |
| | pan list | p95 | 42 (14–194) | 38 (31–41) |
| | stats | p50 | 53 (50–69) | 59 (56–112) |
| | | p95 | 172 (132–480) | 172 (132–275) |
| | | max | 371 (273–623) | 215 (142–306) |
| | roll | p50 | 76 (72–80) | 118 (81–211) |
| | | p95 | 137 (86–184) | 268 (212–567) |
| | rating | p95 | 62 (60–96) | 86 (64–101) |
| One sign-in after another, 6 runs each | events | p50 | 83 (81–84) | 5 (5–6) |
| | | p95 | 184 (183–186) | 13 (11–16) |
| | | max | 887 (546–1337) | 49 (43–93) |
| | pan list | p95 | 150 (143–192) | 32 (29–39) |
| | sign-in | p50 | 96 (93–99) | 104 (103–105) |
| | | p95 | 123 (104–147) | 123 (118–129) |
| Roll, rate, list without pauses (0007's load), 4 runs each | pan list | p50 | 95 (84–108) | 124 (93–142) |
| | | max | 2934 (1741–3249) | 272 (236–322) |
| | roll | p50 | 189 (178–196) | 230 (217–277) |
| | | p95 | 879 (410–1815) | 1580 (1323–1677) |
| | | max | 6043 (5523–6725) | 3024 (2437–5028) |
| | rating | p95 | 304 (279–312) | 606 (345–738) |
| Reads only, without pauses, 4 runs each | events | p50 | 31 (22–56) | 106 (95–165) |
| | stats | p50 | 100 (82–104) | 510 (504–579) |
| | | max | 3146 (2789–4301) | 871 (845–1016) |
| | all 192 requests | s | 3.7 (3.7–4.8) | 7.0 (7.0–8.4) |
| | server CPU | s | 4.8 (4.7–6.4) | 14.4 (13.2–14.7) |

The evening is about ten times faster than life: six phones ask for events every second and roll, rate
and list pans every three, two screens ask for stats twice a second.

- **Better:** what a phone asks for all evening no longer waits. In every run the events' 95th
  percentile fell below the best one before, at the real pace too, most of all beside sign-ins. In
  the faster loads with writes, the longest wait for events or the pan list fell to between a half
  and an eighteenth.
- **Worse:** writes. A roll now shares Python's lock with the reads it used to keep out: in the evening
  its median rose by about 40 ms, and its 95th percentile rose in every pair, by a factor of 1.3 to
  3.7. At the real pace they rose by about 20 and 40 ms. Without pauses its 95th percentile rose too,
  though its maximum halved.
- **Worse, slightly:** the pan list at the real pace, whose 95th percentile rose from 43 to 63 ms.
- **Worse:** reads without pauses take twice as long in all and three times the CPU, as four threads
  compete for Python's lock instead of taking turns. No client of the app asks without pauses.
  Making Python switch threads more often (0.5 instead of 5 ms) didn't help in a short trial.
- **Inconclusive:** stats and the pan list in the evening, whose ranges overlap, and the total time of
  0007's load (7.6 s before, 7.7 s after).

We accept slower rolls. At the pace the app really polls, a roll takes about 20 ms longer, and about
40 ms longer at the 95th percentile, for the same server CPU, while the events' 95th percentile drops
from about 200 to about 40 ms. The much slower rolls appear only when the screens ask several times
faster than they do.

## Consequences

- A GET sees the database as of its first query, whatever commits meanwhile. Its answer is one
  consistent state, as before, but can be older by the time it takes to compute it. Whoever has the
  answer to a write sees that write in the next GET.
- A GET that writes by mistake fails with "database is locked", busy timeout or not, if another
  transaction has committed since its first query or is writing at that moment; otherwise the write is
  lost without an error.
- `/api/health` no longer waits for the lock, so it answers while a write is stuck.
- A slow GET's `waited_ms` in the log is about 0. What it waits for now, Python's global lock, counts
  as its own time.
- SQLite can't reset the `-wal` file while any read is open. A long read makes it grow, as the backup
  does, and so do short ones that overlap without a gap: six clients reading without pause beside
  writes made it 79 MB in 24 seconds. With pauses of half a second it levelled off at 8.6 MB. No
  client of the app reads without pause.
- Writes still wait for each other. The longest thing left under the write lock is password hashing
  (signing in, registering, claiming, changing a password). It no longer delays reads, but still
  delays rolls and ratings. Moving it out of the transaction is not part of this change.
