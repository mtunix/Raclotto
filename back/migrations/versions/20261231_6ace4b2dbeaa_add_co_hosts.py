"""add co-hosts

Memberships gain ``co_host``. Nobody from before is one: until now only a session's creator and admins managed it.
Like the first revision, it leaves the column alone where an unstamped database built by create_all already has it.

Revision ID: 6ace4b2dbeaa
Revises: 284ed264e714
Create Date: 2026-12-31
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "6ace4b2dbeaa"
down_revision: str | None = "284ed264e714"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    if "co_host" not in {column["name"] for column in sa.inspect(op.get_bind()).get_columns("user_sessions")}:
        op.add_column("user_sessions", sa.Column("co_host", sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade() -> None:
    op.drop_column("user_sessions", "co_host")
