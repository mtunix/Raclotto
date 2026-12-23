"""The database's revision: a random name for its state, new after every commit and every start (ADR 0013).

`revision.current()` read before a query names a state no newer than the one the query sees, because a
commit advances the revision only once others can see it. So an answer kept under an old revision may be
fetched again needlessly, but an outdated one never passes for current.

It lives in memory: a write from outside this process doesn't advance it.
"""

import secrets


class Revision:
    def __init__(self) -> None:
        self.advance()

    def current(self) -> str:
        return self._name

    def advance(self) -> None:
        # Random rather than counted: a restart can't repeat one, and threads need no lock.
        self._name = secrets.token_hex(8)


revision = Revision()
