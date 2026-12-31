# Let members manage a session too

- Status: accepted
- Date: 2026-12-31

## Context

Only a session's creator and admins manage it: they roll the rounds, seat who has no phone, start the bingo, end the
evening. With the creator's phone empty or in the kitchen, all of that stops, and most tables have no admin. So
somebody else has to be able to do it. The delicate part is not the rounds but the diet of a seated guest: whoever
manages one of their sessions may replace it as a whole ([0018](0018-let-whoever-manages-a-session-roll-for-its-members.md)),
and a wrong allergy is worse than an evening without rounds.

## Decision

- The creator or an admin makes a member a **co-host**, for this session, until they are dismissed or step down. It is
  a flag on the membership (`user_sessions.co_host`), so it goes with the membership and says nothing about another
  session, not even one of the same party.
- A co-host may do **everything that managing the session covers**, and only two things not: delete it, and appoint or
  dismiss co-hosts. There is one rule, `Permissions.may_manage_session`, and nothing asks who created the session.
  Something new that managing should cover gets it by asking there.
- A guest with a phone may be a co-host. A seated guest can't, having nothing to manage it with, nor the creator, who
  does so already.
- A dismissal counts from the next request on: the right is read from the database each time, and a poll with a held
  answer is refused as well, since any change makes every held answer an old one
  ([0013](0013-answer-polls-that-find-nothing-new-with-a-304.md)).
- The backend says what the viewer may do (`may_manage`, `may_delete`, a pan's `may_remove_photo`) instead of who
  created a session. The browser compares no ids, so the rule stands in one place. An open session asks for itself every
  ten seconds, so whoever was just appointed sees it without reloading.

**A co-host may state a seated guest's diet anew.** Without that, the one person who can correct a mistake is the one
whose phone is away, while others go on rolling rounds with the wrong diet: a missing allergy would go into pan after
pan. A co-host who seats somebody must also be able to put their own slip right. What protects the guest stays exactly
as it was, whoever does it:

- Every flag has to be said, nothing is preset, and no answer contains what is stored, so the form can't show it.
- The whole diet is replaced, only after the form asked to confirm that the guest themselves was asked, and only when
  the request says that it is the same person.
- Two who correct at once are two requests one after the other: the later one counts as a whole, never a mix of both. A
  round goes by the diet from before or after.
- Warnings about an allergen added to a pan of theirs ([0019](0019-warn-whoever-has-a-pan-of-an-allergen-added-to-it.md))
  go to the creator **and** every co-host, each to dismiss for themselves: the point of a co-host is that the
  creator may not be looking. Admins hear them only when there is neither.

The price is that more people know more. A co-host sees who has no phone, from a skipped guest that their diet leaves
nothing, and from a warning which allergen they avoid. So it is the creator's or an admin's choice for one person each, never
a default or something a member can take, and the text beside the switch says that this is part of it.

Rejected:

- Everything but the diet: a co-host would seat guests and be unable to correct their own mistake, and the evening with
  the creator away is exactly the one in which nobody else can.
- Showing co-hosts the stored diet so they needn't ask: it would be read instead of asked for, and an old mistake
  confirmed.
- Every member may manage: it takes one joker at the table to end the evening, and every member would learn of the
  allergies.
- Passing the session on to a new creator: the old one would be out of it, and it doesn't come back by itself.

## Consequences

- A co-host can close and reopen the session, take it out of its party and link it with one they manage themselves.
  They can also remove anybody's photo. Two of these can't be undone: a removed photo, and taking a session out of a
  party of two. That dissolves the party and deletes the event settings it shared, so the app asks first and says so;
  linking the sessions again makes a new party without them. It goes by the list on the screen, which can be ten seconds
  old: when somebody else has just linked or unlinked a session, the question can be missing or not be needed.
- Two people can change the event settings at once. Per type, the last one to save wins, and the other isn't told.
- Dismissing somebody takes nothing back that they did. A guest they seated in a session of their own as well stays
  theirs to correct, as with any two managers of one guest (0018), and warnings they were given stay with them. Nobody
  appointed later gets the earlier warnings.
- A closed session keeps its co-hosts: they can reopen it from the start page.
- "Local Host" and whatever else counts sessions somebody created goes by who created them.
- Answers with sessions or pans depend on who asks, the dashboard's too. `Permissions` reads all memberships of the
  viewer with one query for a whole answer; `test_budgets.py` holds that.
