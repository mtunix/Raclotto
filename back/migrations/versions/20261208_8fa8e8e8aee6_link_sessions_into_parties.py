"""link sessions into parties

A party links sessions in different places; ``party_session`` holds each session's party, at
most one. Like the earlier revisions, it leaves a table alone where an unstamped database built
by create_all already has it.

Revision ID: 8fa8e8e8aee6
Revises: 0384dc9c6d61
Create Date: 2026-12-08
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "8fa8e8e8aee6"
down_revision: str | None = "0384dc9c6d61"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _tables() -> set[str]:
    return set(sa.inspect(op.get_bind()).get_table_names())


def upgrade() -> None:
    tables = _tables()
    if "party" not in tables:
        op.create_table(
            "party",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )
    if "party_session" not in tables:
        op.create_table(
            "party_session",
            sa.Column("session_id", sa.Integer(), sa.ForeignKey("session.id"), primary_key=True),
            sa.Column("party_id", sa.Integer(), sa.ForeignKey("party.id"), nullable=False),
        )
        op.create_index("ix_party_session_party_id", "party_session", ["party_id"])


def downgrade() -> None:
    op.drop_index("ix_party_session_party_id", "party_session")
    op.drop_table("party_session")
    op.drop_table("party")
