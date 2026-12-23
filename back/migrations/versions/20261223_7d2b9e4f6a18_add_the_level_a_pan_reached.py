"""add the level a pan reached

A pan gains ``reached_level_id``. Pans rolled before keep null, which says nothing about them: a
deleted pan's XP stays with its author, so what they reached can't be worked out afterwards. Like
the earlier revisions, it leaves the column alone where an unstamped database built by create_all
already has it.

Revision ID: 7d2b9e4f6a18
Revises: cbe26c071f53
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "7d2b9e4f6a18"
down_revision: str | None = "cbe26c071f53"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

REACHED_LEVEL = "fk_pan_reached_level_id_level"


def upgrade() -> None:
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("pan")}
    if "reached_level_id" not in columns:
        with op.batch_alter_table("pan") as batch:
            batch.add_column(sa.Column("reached_level_id", sa.Integer(), nullable=True))
            batch.create_foreign_key(REACHED_LEVEL, "level", ["reached_level_id"], ["id"])


def downgrade() -> None:
    with op.batch_alter_table("pan") as batch:
        batch.drop_constraint(REACHED_LEVEL, type_="foreignkey")
        batch.drop_column("reached_level_id")
