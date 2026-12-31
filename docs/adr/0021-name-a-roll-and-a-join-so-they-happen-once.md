# Name a roll and a join, so they happen once

- Status: accepted; where the ids are kept superseded by [0028](0028-keep-an-unanswered-roll-across-a-reload.md)
- Date: 2026-12-24

## Context

On a bad connection an answer gets lost after the server did its work. Rolling again made a second pan and earned XP
twice; joining again failed, since the guest's own first try had taken the name. A round already had an id for this
([0018](0018-let-whoever-manages-a-session-roll-for-its-members.md)).

## Decision

The browser makes up an id for each roll and join, and asks again with the same one until an answer comes
(`askOnce`). For a known id the server answers with what it did the first time:

- **A roll** (`roll_id`, unique per user) answers with the same pan and its XP, also once the session is closed. Without
  the achievements and events, which nothing links to the pan; both are shown elsewhere.
- **A join** (`join_id`) signs in the same guest, if the name is the same too, and takes the diet stated now, which may
  have been corrected in between. The id gets whoever has it into the account, so only its hash is stored, and it is
  worth nothing once the guest sets a password.

The id is optional, for pages still open from before an update.

## Consequences

- The browser keeps the ids in memory, for ten minutes, and per request: other counts or another name are another
  question. After a reload or with other counts, a pan whose answer got lost is in the history and rolling makes another.
- XP told again assumes that nothing else earned any in between. The stored XP is right either way.
- Registering with an invite has no id: the account has a password, so its owner signs in.
