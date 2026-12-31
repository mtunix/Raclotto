# Count failed logins by the name they mean

- Status: accepted; supersedes the key and what a sign-in clears in
  [0005](0005-keep-the-login-throttle-in-memory.md)
- Date: 2026-12-31

## Context

Failed sign-ins were counted per client address and the name or email as typed, and a sign-in cleared that count.
Names are cleaned now (`clean_name`), and sign-in finds "ana" for "ana " too, the space a phone's keyboard adds. By
the typed text, each space or invisible character would have opened a new count, and five more guesses at the same
account.

Names stored before that are as they were typed. So "ana " and "ana" can be two accounts, and the older one signs in
only with its own spelling.

## Decision

- The key is the client address and the spelling sign-in looks up (`Accounts.looked_up_as`), case-folded: what was
  typed if an account is stored that way, else that cleaned. Text longer than any name or email is never cleaned.
- A sign-in clears the counts of the account it found, at its name and at its email (`Accounts.sign_in_names`),
  whichever was typed. A name or email that would sign in somebody else is left out.

The limit, the window and the memory stay as 0005 has them. Name and email still count apart.

Rejected: the account's id as the key. An unknown name has none, so the pause would tell which names exist, and which
email belongs to which name.

## Consequences

- No spelling gives extra guesses at an account, and typing a space costs nobody their sign-in.
- The key ignores case, while names don't: "Ana" and "ana" can be two accounts that share one count, and a sign-in to
  one clears it for the other.
- The pause can reveal that an untidy older spelling exists: while "ana" is paused, "ana " isn't if it is an account
  of its own.
