"""add the pans a cheese strike hit

Pans gain ``cheese_on_strike``: cheese was asked for, and a strike kept it off. Pans from before don't say, though a
strike may have hit one. Like the first revision, it leaves the column alone where an unstamped database built by
create_all already has it.

Revision ID: c6d2a8f4b103
Revises: b7e3f1a59c24
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "c6d2a8f4b103"
down_revision: str | None = "b7e3f1a59c24"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    if "cheese_on_strike" not in {column["name"] for column in sa.inspect(op.get_bind()).get_columns("pan")}:
        op.add_column("pan", sa.Column("cheese_on_strike", sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade() -> None:
    op.drop_column("pan", "cheese_on_strike")
