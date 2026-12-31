# Pair a screen by a short code

- Status: accepted; extends whom a poll's tag names in
  [0013](0013-answer-unchanged-polls-from-a-revision-in-memory.md)
- Date: 2026-12-31

## Context

The dashboard is made for a TV at the table, but somebody had to sign in there. An account typed with a remote control
stays signed in on a device everybody uses, and a guest made for the TV counts as a person in the standings.

A screen needs little: it reads one session's dashboard. And it stands where everybody reads it, so what it shows
can't be meant for one person.

## Decision

- **A display is no user.** It is a row of its own (`display`): the hash of its token, the session it shows, who
  paired it and when. It joins nothing, has no name and no diet, and is deleted with its session. If the user who
  paired it goes, it stays.
- **The screen asks first.** `/tv` gets a token of 256 random bits (`rcd_…`, no JWT: it has to be revocable, and says
  nothing by itself) and a code to show. Whoever manages the session types that code. So nothing secret is ever typed
  on the TV, and a session gets onto a screen only by the code that stands on it.
- **Six characters out of twenty** (`3479ACDEFHJKMNPRTWXY`), none of which looks like another across a room, for five
  minutes. Then the screen shows a new one. Case, spaces and dashes don't matter when it is typed.
- **A display's token opens nothing by default.** `@require_auth` accepts users only. Three GETs say otherwise
  (`@require_auth_or_display`): the stats, the ingredient of the hour and the bingo game. Only with exactly the
  display's own `session_key`, or the `party_id` its session has now, and no other parameter. The guard decides that,
  not the handler: it runs before a 304 too, and nobody can forget it. A fourth, `GET /displays/me`, is about the
  display itself. `test_display_api.py` asks every registered endpoint with a display's token, so a new one is refused
  or the test fails.
- **A display is a viewer who may do nothing.** Answers say what the viewer may (`may_manage`, `may_remove_photo`), so
  they ask `Permissions(display)`, which has no user: every rule answers no, whoever paired the display and whoever has
  its number, also where a session has no creator. It looks up no memberships.
- **Greetings show, private events don't.** Another table's greeting (ADR 0030) is among the events of the stats. The
  list of events stays closed to a display, since that is what a user hasn't dismissed. Nobody greets back from there.
- **Not all time.** Its leaderboard names everybody who was ever at any table of this server, and the screen stands at
  one, where guests see it. The leaderboard is part of every `/stats` answer, so a display gets it empty.
- **Nothing that tells of one person's diet.** The ingredient of the hour is marked for the person who asks. For a
  display it is marked for somebody who eats everything (`Diet.of_nobody`), so never as unsuitable. The bingo game
  comes without a card.
- **The join code is shown,** though only members see it elsewhere: the QR code on the dashboard is for the table the
  screen stands at.
- **The tag of a poll names the kind of asker,** not only the number: display 7 and user 7 ask for the same address,
  and one browser may be both. On the page, `/tv` has its own storage key and its own cache for the same reason. A 401
  there signs nobody out.
- **Whoever manages the session** pairs, lists and unpairs its displays: its creator, a co-host until they are dismissed
  (ADR 0029), an admin. A closed session takes no new ones and keeps
  those it has: the final standing stays on. The screen itself can always give up its session for a new code
  (`replaces`): nobody can open the settings of a closed session, and whoever stands before a screen that shows the
  wrong one may not manage that.
- **Out of date is said.** After 20 seconds without an answer, the dashboard says since when, by the device's clock,
  on a TV or not, and celebrates nothing. A read that isn't answered within 15 seconds is given up, or a connection
  that broke off unnoticed would hold back every poll after it.

## Guessing a code

Only somebody signed in who manages a session can try codes at all. A wrong and an expired one get the same answer.
After 20 wrong ones within 15 minutes, both the user and the network have to wait: the user, because addresses are
cheap, the network, because guests' accounts are. An IPv6 network counts as one (/64). A right code clears no count,
or one's own screen would buy 20 more tries.

There are 20⁶, 64 million codes. One account has a chance of 1 in 3.2 million per waiting screen.

Somebody with many accounts behind many addresses gets past both limits, and then only the server slows them down:
each try holds the database's one write lock (0007), so they are taken one after another. With the limits off, a
server on a fast developer machine took 40 to 110 tries a second. At 110 for the whole five minutes, that is 33,000
tries: a chance of 1 in 1,900 for each screen waiting at that time. It takes 1,650 accounts and as many networks for
those five minutes, 5,000 to keep it up, while nobody else gets a pan out of the server. A screen that waits all night
gets a new code every five minutes and would be hit after about a week of that.

What they win is small: somebody's TV shows the attacker's session until its owner has it show a new code. They learn
nothing, and get into no session: a code says nothing about the one it will be paired with. We accept that.

Without signing in, somebody can only make displays, 40 per network in 15 minutes. From many networks that fills the
table with waiting rows, until the next one made after five minutes deletes them. More of them also make each random
guess likelier to hit one, but then it hits the attacker's own.

Rejected:

- Signing in by a link or QR code from the phone: the TV would be a user, with everything that user may do.
- A read-only user: every endpoint, list of members and achievement would have to leave it out.
- A link with the token in it, opened on the TV: nobody types that with a remote control, and it stays in its history.
- Longer codes: safer against something that already gives nothing away, and harder to read out.
- A limit on all wrong codes together: a single person could then keep everybody from pairing.

## Consequences

- A display polls `/displays/me` every three seconds. Unchanged, that is a 304 after looking up its token.
- Whoever has the token sees that dashboard until the display is unpaired: it isn't bound to the device.
- An endpoint that a display is to read needs the guard, an answer that is right on a screen everybody reads, and its
  place in the test's list.
- The counts are in memory, like the other limits (0005): a restart forgets them. The codes stay.
- Wrong codes typed at one table count for everybody behind that address. After 20 of them, nobody there pairs a
  screen for a while.
