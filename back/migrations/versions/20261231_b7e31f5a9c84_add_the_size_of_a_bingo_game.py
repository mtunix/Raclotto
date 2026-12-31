"""add the size of a bingo game

Every game from before was played on cards of five by five and goes on as it is. The way back deletes games of another
size with their cards, which the code from before would read wrongly. Like the earlier revisions, it leaves a column
alone where an unstamped database built by create_all already has it.

Revision ID: b7e31f5a9c84
Revises: 5008285bb0df
Create Date: 2026-12-31
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b7e31f5a9c84"
down_revision: str | None = "5008285bb0df"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("bingo_game")}
    if "size" not in columns:
        op.add_column("bingo_game", sa.Column("size", sa.Integer(), nullable=False, server_default="5"))


def downgrade() -> None:
    op.execute("DELETE FROM bingo_card WHERE game_id IN (SELECT id FROM bingo_game WHERE size != 5)")
    op.execute("DELETE FROM bingo_game WHERE size != 5")
    op.drop_column("bingo_game", "size")
