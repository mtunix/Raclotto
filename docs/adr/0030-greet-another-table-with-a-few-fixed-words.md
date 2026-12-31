# Greet another table with a few fixed words

- Status: accepted
- Date: 2026-12-31

## Context

The tables of a party see each other's pans and standings, but nobody can call over. A chat would do more than that: it
wants reading, answering and moderating, and lets anybody who came by a join link write anything onto another family's
television.

## Decision

- A member of an active session sends one of **four fixed greetings** to another active session of the same party. The
  greeting is an enum on the wire, the words are in the locales, and each reader gets them in their own language.
- **Only members**, no admin from outside: the greeting is in the name of the table (`Permissions.cheer`). It takes no
  managing, unlike everything else about a party.
- **The other table hears it through the event `cheer`**, announced by `Cheers` as a round is: no config switches it off,
  and it neither waits for the rhythm of the surprises nor delays them
  ([0024](0024-give-surprises-a-rhythm.md)). It names who sent it and from which session, as they were called then.
- It is **news for two minutes**, and only the newest is shown, in a notice of its own: it covers no trade that somebody
  still has to make. `Events.pending` tells the last ten, so a table nobody dismisses them at doesn't
  carry a whole evening's in every poll.
- **One per sending session every fifteen seconds**, whoever sends it and to whichever table. It is counted in memory
  like the other limits ([0005](0005-keep-the-login-throttle-in-memory.md)) and forgotten at a restart. A greeting
  that was refused doesn't count.
- The dashboard shows it itself while it fills the screen, where the page's notices are out of sight.

Rejected:

- Free text, even a short one: somebody would have to answer for it.
- A limit per person: with eight at a table the other one would get a greeting every other second.
- An evaluator with a cooldown: that is for surprises that a fact sets off by chance, and nobody chooses those.
- A toast: the big screen can't show one in fullscreen, and it is gone before anybody looks up.

## Consequences

- It earns nothing, no XP and no achievement, so there is no reason to send more than one means.
- The table that hears greetings can't mute them: no switch covers them. Each person can only dismiss what they were
  shown, for themselves, or whoever manages the session takes it out of the party. The fifteen seconds and the single
  notice keep that bearable.
- A greeting is kept like any event and shows in the feed of the table that heard it and in the party's, which tell the
  last three, so that a cheerful evening leaves room for the rest.
- A greeting that is dropped from the enum leaves its old events without their data, and the browser then tells them as
  an unknown event.
- Two tables that were just unlinked can't greet any more; a greeting sent before stays with whoever heard it.
