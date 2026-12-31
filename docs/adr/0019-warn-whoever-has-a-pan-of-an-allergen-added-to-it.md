# Warn whoever has a pan of an allergen added to it

- Status: accepted; who hears for a seated guest extended by [0029](0029-let-members-manage-a-session-too.md)
- Date: 2026-12-24

## Context

A check covers a label ([0014](0014-keep-unchecked-ingredients-from-whoever-avoids-an-allergen.md)), and people misread
labels. When somebody adds the egg that was overlooked, later rolls leave the ingredient out, but whoever has it on
their plate heard nothing. The whole table reads an event, and none may tell of somebody's diet
([0018](0018-let-whoever-manages-a-session-roll-for-its-members.md)), so a warning needs one reader.

## Decision

- Adding an allergen, by an edit, a trait or an import, warns everybody who avoids it and got a pan with the
  ingredient in the last three hours. That is longer than a pan takes to eat: whoever has eaten it wants to know too.
- Somebody a trade told to take food from the pan is warned as well. The app doesn't know whether they did.
- For somebody without a phone the session's creator is warned, with their name; without a creator, every admin.
  Nobody else can tell them. Whoever manages the session may state that diet, though another manager may have done so.
- The warning is an event with one reader (`Event.only_for_user_id`). It appears in no feed, and for anybody else
  dismissing it is the 404 of an event that doesn't exist. It goes with its reader's account.
- No config switches it off, it has a notice of its own above all others, and it stays until it is dismissed, also
  if the allergen is taken off again: that may be the mistake, and the warning says to look at the package.

Rejected:

- Working it out from the pans with each poll: it would vanish with a correction, and a dismissal needs a row anyway.
- Warning of a refill, another name or a check taken back: mostly the next package, which isn't on the plate yet.
- Telling the table that something changed, without a name: whoever then looks worried is known all the same.

## Consequences

- It reaches only a phone that has the session open, up to ten seconds later. It doesn't replace asking.
- Two pans with the ingredient make one warning, which names the newer one.
- A deleted pan warns nobody, though it may still be on a plate: its author's, or that of whoever took it in a trade
  before. Its ingredients are gone with it.
- The dashboard may stand where everybody sees it, under its owner's account. There the notice says only that there is a
  message, and leads to a page that shows it.
- An older release would show a private event to the whole table, so the downgrade deletes them.
