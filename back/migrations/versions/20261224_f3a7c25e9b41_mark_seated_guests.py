"""mark seated guests

Nobody could seat anyone before this revision, so no user stored so far is one: a guest without a
password joined on their own phone.

Revision ID: f3a7c25e9b41
Revises: d94b6f2c8e17
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "f3a7c25e9b41"
down_revision: str | None = "d94b6f2c8e17"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    if "seated" in {column["name"] for column in sa.inspect(op.get_bind()).get_columns("user")}:
        return
    op.add_column("user", sa.Column("seated", sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade() -> None:
    op.drop_column("user", "seated")
