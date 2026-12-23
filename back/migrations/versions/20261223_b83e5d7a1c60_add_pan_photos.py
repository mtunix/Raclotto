"""add pan photos

A pan gets at most one photo, in a table of its own. Like the earlier revisions, it leaves the table alone
where an unstamped database built by create_all already has it.

Revision ID: b83e5d7a1c60
Revises: a7d3f09c5b12
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b83e5d7a1c60"
down_revision: str | None = "a7d3f09c5b12"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    if "pan_photo" in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        "pan_photo",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("pan_id", sa.Integer(), nullable=False),
        sa.Column("key", sa.String(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("content", sa.LargeBinary(), nullable=False),
        sa.ForeignKeyConstraint(["pan_id"], ["pan.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("pan_id"),
        sa.UniqueConstraint("key"),
    )


def downgrade() -> None:
    op.drop_table("pan_photo")
