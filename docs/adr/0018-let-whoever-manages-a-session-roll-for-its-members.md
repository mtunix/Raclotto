# Let whoever manages a session roll for its members

- Status: accepted; who manages it extended by [0029](0029-let-members-manage-a-session-too.md)
- Date: 2026-12-24

## Context

Every pan was rolled by the person who eats it, on their own phone. At a table that means waiting for eight people
to find their phones, and whoever has none, a grandparent or a child, eats without a pan. Rolling for somebody
else touches two things that were nobody else's business: what they eat, and whether they want a pan now.

## Decision

- The session's creator or an admin rolls a **round**: one pan for each member they tick. The members aren't asked
  first; they sit at the same table. Everyone else rolls only for themselves.
- Each pan is an ordinary `PanRoll` for its eater. `Diet` and `Drawable` decide what goes in, with the allergen
  check of [0014](0014-keep-unchecked-ingredients-from-whoever-avoids-an-allergen.md); XP and achievements are the
  eater's. Nothing marks the pan as rolled by somebody else.
- One request, one transaction ([0008](0008-one-transaction-per-request-committed-at-the-endpoint.md)): all pans or
  none, and no phone sees half a round. It holds the write lock for as long, so a round has at most 20 people.
- Somebody with nothing to draw doesn't fail the round. They are skipped, and the answer to whoever rolled says for
  how many ingredients only the allergen check is missing, since checking them is what they can do about it. No
  event, statistic or other answer mentions the skipped: it would tell the table about their diet.
- The pans are rolled one after the other in an order drawn by lot, and events happen as they would then: the first
  to roll gets a waiting golden pan, a cheese strike hits those after it, two of the same round may swap.
- The `round` event names who got which pan. It isn't an `EventType` and has no config, because it is how a phone
  learns of its pan. That notice comes before any other. Only a trade the user still has to make goes first, if it
  is newer and not of the pan the round announces: nobody hands over what they don't know they have.
- Somebody without a phone is **seated**: a guest account with a name and every diet flag stated. The form asks to
  confirm that they were asked. The answer carries no token, and nobody can sign in as them. The account is marked
  (`User.seated`), because a guest with a phone has no password either and must never be changed this way.
- A seated guest's diet is **stated anew** under the same name, by whoever manages one of their sessions, in any
  session of theirs: so a mistake is corrected, and the same person can come again. The new diet replaces the old
  one completely, and the request has to say that it is the same person (`same_person`); without it the answer is
  `guest_known`, since two people of one name must not get each other's allergens. Every other name in use is
  "taken", without a word on whose it is. No answer contains the stored diet, so the form can't show it. It presets
  nothing either, for anybody it seats: what they eat and what they avoid each have to be said, "none of the seven"
  included, or a preset would erase an allergy that nobody meant to touch.
- Seated guests who are in no other session are deleted with theirs, pans, XP and achievements included. Nobody
  would be left who may correct them, and their name would be taken for good.
- The browser makes up an id for each round, and the event keeps it. Asked for again with the id of a round already
  rolled in the session, the server rolls nothing and says so (`round_already_rolled`). The page keeps the id, with
  who was ticked and the options, until it has an answer. For another selection or other options it first asks what
  became of the earlier round (`findRound`, for managers only: whether it was rolled and who got a pan) and says so
  before it rolls the new one with an id of its own.

Rejected:

- One request for each person from the browser: a lost connection leaves half a table without a pan, and the lock is
  taken as often.
- Asking each member first: the round would wait for the phones it is meant to do without.
- Pans without an account for whoever has no phone: every pan has an author, and their diet has to be stored
  somewhere.

## Consequences

- A manager learns, from somebody being skipped, that their diet leaves nothing. They need it to help.
- Whoever manages a session a guest is seated in learns that the name is that of a seated guest, and who those are
  (`listSeatedGuests`); nobody else does.
- An admin manages every session, so they can correct any seated guest, and seating one in another person's session
  makes that session's creator one of those who may. Being in the same party gives nobody that right.
- In a closed session no diet is corrected; an open one of the same manager does it.
- Correction and round both take the write lock, so a round goes by the diet from before or after the correction,
  never a mix. Pans rolled and trades announced before it stay as they are, although they may hold what the guest
  avoids by now; the form says so.
- Nobody tells a seated guest about an allergen the app learns later (`allergen_notice_due` reaches phones only). A
  migration that adds one makes them count as tolerating it, so whoever manages the session has to state their diet
  anew.
- In a session with 300 pans a round of ten takes the write lock for about 0.4 seconds on an idle laptop, one of
  twenty for about 0.6; a small server takes longer. The round loads the session's pans once and judges every
  achievement by them. Other writes wait that long. A read needs no lock
  ([0012](0012-let-reads-run-beside-a-write.md)), but it needs a thread of the server, and each waiting write
  occupies one: once they occupy all of them, reads wait too.
