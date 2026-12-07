"""mark hand-picked pans

Pans gain ``hand_picked``, since a hand-picked pan earns no XP; every existing pan counts as
rolled. Like the first revision, it leaves the column alone where an unstamped database built by
create_all already has it.

Revision ID: 0384dc9c6d61
Revises: b474c6044690
Create Date: 2026-12-07
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0384dc9c6d61"
down_revision: str | None = "b474c6044690"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _columns(table: str) -> set[str]:
    return {column["name"] for column in sa.inspect(op.get_bind()).get_columns(table)}


def upgrade() -> None:
    if "hand_picked" not in _columns("pan"):
        op.add_column("pan", sa.Column("hand_picked", sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade() -> None:
    with op.batch_alter_table("pan") as batch:
        batch.drop_column("hand_picked")
