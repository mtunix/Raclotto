"""name rolls and joins

Pans gain ``roll_id`` and users ``join_id_hash``, by which a roll and a join are asked for again once their answer
got lost. Every row from before keeps null: nobody asks for those any more.

Revision ID: b7e3f1a59c24
Revises: a4c9d2e71b36
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b7e3f1a59c24"
down_revision: str | None = "a4c9d2e71b36"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

INDEX = "ix_pan_user_id_roll_id"


def _columns(table: str) -> set[str]:
    return {column["name"] for column in sa.inspect(op.get_bind()).get_columns(table)}


def upgrade() -> None:
    if "roll_id" not in _columns("pan"):
        op.add_column("pan", sa.Column("roll_id", sa.String(), nullable=True))
    if INDEX not in {index["name"] for index in sa.inspect(op.get_bind()).get_indexes("pan")}:
        op.create_index(INDEX, "pan", ["user_id", "roll_id"], unique=True)
    if "join_id_hash" not in _columns("user"):
        op.add_column("user", sa.Column("join_id_hash", sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column("user", "join_id_hash")
    op.drop_index(INDEX, "pan")
    op.drop_column("pan", "roll_id")
