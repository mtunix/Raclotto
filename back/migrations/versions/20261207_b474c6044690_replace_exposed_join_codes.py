"""replace exposed join codes

Every signed-in user, guests included, used to receive every session's join code. Now only a
session's members and admins do, and each existing session gets a new code, as random as a new
session's, unlike any code before and unique. The old codes can't come back: downgrading keeps
the new ones.

Revision ID: b474c6044690
Revises: 9a4d2b7c1e35
Create Date: 2026-12-07
"""

import secrets
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b474c6044690"
down_revision: str | None = "9a4d2b7c1e35"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    session = sa.table("session", sa.column("id", sa.Integer), sa.column("join_code", sa.String))
    rows = bind.execute(sa.select(session.c.id, session.c.join_code)).all()
    # Never one in use: the unique constraint holds after every single update.
    taken = {join_code for _, join_code in rows}
    for session_id, _ in rows:
        join_code = secrets.token_urlsafe(9)
        while join_code in taken:
            join_code = secrets.token_urlsafe(9)
        taken.add(join_code)
        bind.execute(session.update().where(session.c.id == session_id).values(join_code=join_code))


def downgrade() -> None:
    pass
