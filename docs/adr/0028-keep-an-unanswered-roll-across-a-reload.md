# Keep an unanswered roll across a reload

- Status: accepted
- Date: 2026-12-31

## Context

A roll, a join and a round are asked for with an id, so that asking again after a lost answer does nothing twice
([0021](0021-name-a-roll-and-a-join-so-they-happen-once.md),
[0018](0018-let-whoever-manages-a-session-roll-for-its-members.md)). The ids of rolls and joins were kept in memory. But
where an answer gets lost, people reload the page, and a phone drops the tab in the background: the same roll then made
a second pan with its XP, and a guest couldn't join any more, since their own first try had taken the name. A round's id was
in `sessionStorage`, which outlives a reload but not a closed tab, and stayed there for whoever signed in next.

## Decision

- **What has no answer yet is kept twice** (`lib/api/unanswered.ts`), from before the request on: in the
  `sessionStorage` of the tab that asked, where it outlives a reload, and in `localStorage`, where a tab opened after
  that one was closed finds it. A tab looks at its own first. The same question within ten minutes gets the same id, as
  before. A round is remembered for twelve hours, the evening: whoever asks for it again is told that it was rolled, and
  can roll another.
- **It is forgotten** when it is answered or refused, when its time is up (cleared away when the app opens), and
  altogether on sign-out. After a 401 a user's own stay: if they sign in again, they still mean them, and nobody else finds them.
- **It belongs to who asked.** The user's id is part of the key, so also in a browser where one tab still has somebody
  else signed in, nobody's question gets another's id.
- **A tab holds on to what it asked until it has an answer itself.** In `localStorage` tabs do overwrite each other's:
  all rounds of a session are one question there, so that another round finds the last one and first asks what became of
  it. A tab that is told so forgets the shared item, not the one of the tab that asked, which would otherwise roll the same
  round anew. Whichever tab asks again holds on to it from then on too.
- **It is forgotten only by the id it was asked with,** so a late answer in one tab doesn't forget what another asked since.
- **Storage that is missing, full or holds rubbish** changes nothing: the ids are in memory then.
- **A join's id is kept too.** It gets whoever has it into the guest's account until they set a password, but whoever
  can read this storage reads the token beside it, which does the same. It is there only while the answer is missing. Without it the
  guest is locked out of their own name, which is the worse end of a lost answer. Whoever joins on the same device
  within ten minutes under the same name gets that guest's account, as before without a reload.
- **A sign-out ends that for every tab.** A join is asked before anybody is signed in, so its key names no user, and
  another tab may still hold it. When somebody last signed out is kept in `localStorage`, and what was asked under nobody
  before that no longer counts, also in a tab that slept through it. A 401 is a sign-out only for the token it was asked
  with: a wrong password, which has none, ends nothing.

Rejected:

- `sessionStorage` alone: gone with the tab, which is what a phone kills.
- `localStorage` alone: a second tab that asks what became of a round makes the first forget it, and everybody gets a
  second pan.
- One item with all questions: two tabs that write it at once lose one.
- Asking the server for the last pan when the page opens: it can't tell a pan nobody saw from one somebody did.

## Consequences

- Only the same question finds its id. The counts of a roll outlive a reload, its options (preparation type, cheese)
  don't: whoever had one on has to turn it on again, or rolls another pan. The lost one is in the history.
- Two tabs of one user that roll the same while neither has an answer get the same pan.
- A tab copied from another while its roll is under way has a copy of its `sessionStorage`, and holds on to that roll as if
  it had asked itself: the next wish for the same pan there is answered with the old one, for ten minutes at most. The one after
  it rolls a new pan.
- Signing out clears the device and the tab it happens in. Another open tab keeps its own until its time is up, for the
  same user only; what it asked under nobody is over.
- A guest whose join got no answer is locked out of their name if, before they ask again, somebody signs out in another tab or
  is signed out there by a 401. That is rare, and the other end would be somebody else in their account.
- A round is lost to a new tab if its own was closed while another tab rolled a different one in the meantime.
- The id of a join that is never asked for again stays on the device until the app is next opened there or signed out of.
