"""give ingredients traits

Stored ingredients get none: nobody has said what they count as, and nothing is guessed from their names.

Plain ``ADD COLUMN``: a batch would rebuild ``ingredient`` and may lose its check constraints.

Revision ID: e5a4c81f9d27
Revises: b83e5d7a1c60
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e5a4c81f9d27"
down_revision: str | None = "b83e5d7a1c60"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    existing = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("ingredient")}
    if "traits" not in existing:
        op.add_column("ingredient", sa.Column("traits", sa.JSON(), nullable=False, server_default="[]"))


def downgrade() -> None:
    op.drop_column("ingredient", "traits")
