# Let an address try many links

- Status: accepted
- Date: 2026-12-24

## Context

Wrong invite tokens and join codes counted together, and five from one address paused both for 15 minutes
([0005](0005-keep-the-login-throttle-in-memory.md)). Everybody at a table shares the host's address, so a few
taps on an old link kept every guest from joining. The page called the right link invalid, too.

An invite token has 256 random bits, a join code 72. Nobody finds one by trying, with or without a limit of five.

## Decision

`link_throttle` lets an address try 50 wrong links in 15 minutes and counts invites and join codes apart. Sign-in keeps
its five: people choose their passwords. A page that couldn't look up a link says so, and calls it invalid only when
the server did.

## Consequences

- An address still can't ask without end, which keeps the log readable and the database free.
- Somebody at the table who tries 50 wrong join codes on purpose keeps the others from joining for a while.
