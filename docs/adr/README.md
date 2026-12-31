# Architecture decision records

Decisions that shape the code and would surprise a reader without their context. Each record has
a status, a date with the commit that made the decision, and its context, decision and
consequences. Number new records after the highest one here; supersede a record with a new one
instead of rewriting it. The domain's vocabulary is in [`GLOSSARY.md`](../../GLOSSARY.md).

| # | Decision | Status | Date |
|---|---|---|---|
| [0001](0001-diet-is-the-one-translation-between-categories-and-diets.md) | Diet is the one translation between ingredient categories and a user's diet | accepted; hand-picked pans narrowed by 0014 | 2026-11-18 |
| [0002](0002-achievements-and-events-react-to-facts.md) | Achievements and events react to facts, inside the caller's transaction | accepted; transaction part superseded by 0008 | 2026-11-18 |
| [0003](0003-generate-the-api-client-from-typed-endpoints.md) | Generate the API client from typed endpoint declarations | accepted | 2026-11-18 |
| [0004](0004-the-database-migrates-itself-at-startup.md) | The database migrates itself at startup | accepted | 2026-11-18 |
| [0005](0005-keep-the-login-throttle-in-memory.md) | Keep the login throttle in memory | accepted; invite links superseded by 0020, the key and what a sign-in clears by 0032 | 2026-11-19 |
| [0006](0006-build-the-frontend-with-vite-vitest-and-playwright.md) | Build the frontend with Vite, Vitest and Playwright | accepted; end-to-end tests start through `back/test/e2e_server.py` | 2026-11-19 |
| [0007](0007-take-the-sqlite-write-lock-at-the-start-of-every-transaction.md) | Take SQLite's write lock at the start of every transaction | accepted; foreign keys superseded by 0009, GET and HEAD by 0012 | 2026-11-19 |
| [0008](0008-one-transaction-per-request-committed-at-the-endpoint.md) | One transaction per request, committed at the endpoint | accepted; a GET's lock and writes superseded by 0012 | 2026-11-20 |
| [0009](0009-sqlite-enforces-foreign-keys.md) | SQLite enforces foreign keys | accepted | 2026-11-20 |
| [0010](0010-serve-pictures-from-public-unguessable-addresses.md) | Serve pictures from public, unguessable addresses | accepted | 2026-12-23 |
| [0011](0011-copy-the-database-before-migrating-it.md) | Copy the database before migrating it | accepted | 2026-12-23 |
| [0012](0012-let-reads-run-beside-a-write.md) | Let reads run beside a write | accepted | 2026-12-23 |
| [0013](0013-answer-unchanged-polls-from-a-revision-in-memory.md) | Answer unchanged polls from a revision in memory | accepted; whom a tag names extended by 0026 | 2026-12-23 |
| [0014](0014-keep-unchecked-ingredients-from-whoever-avoids-an-allergen.md) | Keep unchecked ingredients from whoever avoids an allergen | accepted; what counts as a check, a refill and who hears of checks narrowed by 0034 | 2026-12-23 |
| [0015](0015-keep-pan-photos-in-the-database-without-their-metadata.md) | Keep pan photos in the database, without their metadata | accepted | 2026-12-23 |
| [0016](0016-traits-are-for-play-and-only-ever-add-an-allergen.md) | Traits are for play and only ever add an allergen | accepted; guessing allergens narrowed by 0031 | 2026-12-23 |
| [0017](0017-take-the-metadata-out-of-profile-pictures.md) | Take the metadata out of profile pictures | accepted; how the database file loses what was replaced superseded by 0033 | 2026-12-24 |
| [0018](0018-let-whoever-manages-a-session-roll-for-its-members.md) | Let whoever manages a session roll for its members | accepted; who manages it extended by 0029 | 2026-12-24 |
| [0019](0019-warn-whoever-has-a-pan-of-an-allergen-added-to-it.md) | Warn whoever has a pan of an allergen added to it | accepted; who hears for a seated guest extended by 0029 | 2026-12-24 |
| [0020](0020-let-an-address-try-many-links.md) | Let an address try many links | accepted | 2026-12-24 |
| [0021](0021-name-a-roll-and-a-join-so-they-happen-once.md) | Name a roll and a join, so they happen once | accepted; where the ids are kept superseded by 0028 | 2026-12-24 |
| [0022](0022-declare-each-events-data-once.md) | Declare each event's data once | accepted | 2026-12-24 |
| [0023](0023-play-a-roll-on-a-small-webgl-stage-of-our-own.md) | Play a roll on a small WebGL stage of our own | accepted | 2026-12-29 |
| [0024](0024-give-surprises-a-rhythm.md) | Give surprises a rhythm | accepted; the wait for the next ingredient of the hour superseded by 0037 | 2026-12-29 |
| [0025](0025-let-bingo-marks-belong-to-the-game.md) | Let bingo marks belong to the game | accepted; the fixed five by five superseded by 0035 | 2026-12-31 |
| [0026](0026-pair-a-screen-by-a-short-code.md) | Pair a screen by a short code | accepted | 2026-12-31 |
| [0027](0027-let-everybody-leave-out-single-ingredients.md) | Let everybody leave out single ingredients | accepted | 2026-12-31 |
| [0028](0028-keep-an-unanswered-roll-across-a-reload.md) | Keep an unanswered roll across a reload | accepted | 2026-12-31 |
| [0029](0029-let-members-manage-a-session-too.md) | Let members manage a session too | accepted | 2026-12-31 |
| [0030](0030-greet-another-table-with-a-few-fixed-words.md) | Greet another table with a few fixed words | accepted | 2026-12-31 |
| [0031](0031-suggest-the-likely-allergens-in-the-starter-list.md) | Suggest the likely allergens in the starter list | accepted; who is told that they arrive unchecked narrowed by 0034 | 2026-12-31 |
| [0032](0032-count-failed-logins-by-the-name-they-mean.md) | Count failed logins by the name they mean | accepted | 2026-12-31 |
| [0033](0033-rebuild-the-database-after-cleaning-pictures.md) | Rebuild the database after cleaning pictures | accepted | 2026-12-31 |
| [0034](0034-take-what-the-form-says-for-a-check.md) | Take what the form says for a check | accepted; ingredients nobody has checked by now still open | 2026-12-31 |
| [0035](0035-let-a-bingo-game-choose-its-size.md) | Let a bingo game choose its size | accepted | 2026-12-31 |
| [0036](0036-let-an-open-page-load-an-update-itself.md) | Let an open page load an update itself | accepted | 2026-12-31 |
| [0037](0037-change-the-ingredient-of-the-hour-on-the-hour.md) | Change the ingredient of the hour on the hour | accepted | 2026-12-31 |
