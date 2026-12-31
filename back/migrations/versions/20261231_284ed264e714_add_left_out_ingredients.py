"""add left out ingredients

Which ingredients a user leaves out of their pans. Nobody has said so before, so the table starts empty. Like the
earlier revisions, it leaves the table alone where an unstamped database built by create_all already has it.

Revision ID: 284ed264e714
Revises: 29c429301a68
Create Date: 2026-12-31
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "284ed264e714"
down_revision: str | None = "29c429301a68"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    if "user_left_out_ingredient" in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        "user_left_out_ingredient",
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("ingredient_id", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["user.id"]),
        sa.ForeignKeyConstraint(["ingredient_id"], ["ingredient.id"]),
        sa.PrimaryKeyConstraint("user_id", "ingredient_id"),
    )
    op.create_index("ix_user_left_out_ingredient_ingredient_id", "user_left_out_ingredient", ["ingredient_id"])


def downgrade() -> None:
    op.drop_table("user_left_out_ingredient")
