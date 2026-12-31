"""add bingo

A session gets at most one bingo game, and a user one card in it. Like the earlier revisions, it leaves a table alone
where an unstamped database built by create_all already has it.

Revision ID: 29c429301a68
Revises: c6d2a8f4b103
Create Date: 2026-12-31
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "29c429301a68"
down_revision: str | None = "c6d2a8f4b103"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    tables = sa.inspect(op.get_bind()).get_table_names()
    if "bingo_game" not in tables:
        op.create_table(
            "bingo_game",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("session_id", sa.Integer(), nullable=False),
            sa.Column("key", sa.String(), nullable=False),
            sa.Column("turn", sa.Integer(), server_default="0", nullable=False),
            sa.Column("labels", sa.JSON(), nullable=False),
            sa.Column("marked", sa.JSON(), nullable=False),
            sa.ForeignKeyConstraint(["session_id"], ["session.id"]),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("session_id"),
        )
    if "bingo_card" not in tables:
        op.create_table(
            "bingo_card",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("game_id", sa.Integer(), nullable=False),
            sa.Column("user_id", sa.Integer(), nullable=False),
            sa.Column("labels", sa.JSON(), nullable=False),
            sa.Column("dealt_turn", sa.Integer(), nullable=False),
            sa.Column("won_turn", sa.Integer(), nullable=True),
            sa.ForeignKeyConstraint(["game_id"], ["bingo_game.id"]),
            sa.ForeignKeyConstraint(["user_id"], ["user.id"]),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("game_id", "user_id"),
        )
        op.create_index("ix_bingo_card_user_id", "bingo_card", ["user_id"])


def downgrade() -> None:
    op.drop_table("bingo_card")
    op.drop_table("bingo_game")
