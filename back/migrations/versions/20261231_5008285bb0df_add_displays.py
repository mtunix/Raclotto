"""add displays

A screen that shows a session's dashboard gets a row: with a code while it waits to be paired, with a session after.
There were none before. Like the earlier revisions, it leaves a table alone where an unstamped database built by
create_all already has it.

Revision ID: 5008285bb0df
Revises: 29c429301a68
Create Date: 2026-12-31
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "5008285bb0df"
down_revision: str | None = "29c429301a68"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    if "display" in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        "display",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("token_hash", sa.String(), nullable=False),
        sa.Column("code", sa.String(), nullable=True),
        sa.Column("code_expires_at", sa.DateTime(), nullable=True),
        sa.Column("session_id", sa.Integer(), nullable=True),
        sa.Column("paired_by_user_id", sa.Integer(), nullable=True),
        sa.Column("paired_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(["paired_by_user_id"], ["user.id"]),
        sa.ForeignKeyConstraint(["session_id"], ["session.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("code"),
        sa.UniqueConstraint("token_hash"),
    )
    op.create_index("ix_display_paired_by_user_id", "display", ["paired_by_user_id"])
    op.create_index("ix_display_session_id", "display", ["session_id"])


def downgrade() -> None:
    op.drop_table("display")
