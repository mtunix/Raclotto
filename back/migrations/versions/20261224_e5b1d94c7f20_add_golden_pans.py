"""add golden pans

Pans gain ``golden``, since a golden pan earned double XP; no existing pan was one. Memberships gain
``last_pan_deleted_at``, null until the member deletes a pan. Like the first revision, it leaves a column
alone where an unstamped database built by create_all already has it.

Revision ID: e5b1d94c7f20
Revises: e5a4c81f9d27
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e5b1d94c7f20"
down_revision: str | None = "e5a4c81f9d27"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _columns(table: str) -> set[str]:
    return {column["name"] for column in sa.inspect(op.get_bind()).get_columns(table)}


def upgrade() -> None:
    if "golden" not in _columns("pan"):
        op.add_column("pan", sa.Column("golden", sa.Boolean(), nullable=False, server_default=sa.false()))
    if "last_pan_deleted_at" not in _columns("user_sessions"):
        op.add_column("user_sessions", sa.Column("last_pan_deleted_at", sa.DateTime(), nullable=True))


def downgrade() -> None:
    op.drop_column("user_sessions", "last_pan_deleted_at")
    op.drop_column("pan", "golden")
