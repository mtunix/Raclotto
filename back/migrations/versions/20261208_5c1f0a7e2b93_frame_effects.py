"""frame effects

A user's card glow becomes one of the frame's effects: ``border_effect`` is ``glow`` where
``glow_effect`` was set, else ``none``. ``glow_effect`` stays, retired.

Revision ID: 5c1f0a7e2b93
Revises: fbc40cfa3340
Create Date: 2026-12-08
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "5c1f0a7e2b93"
down_revision: str | None = "fbc40cfa3340"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("user")}
    if "border_effect" not in columns:
        with op.batch_alter_table("user") as batch:
            batch.add_column(sa.Column("border_effect", sa.String(), nullable=False, server_default="none"))
    if "glow_effect" in columns:
        op.execute("UPDATE \"user\" SET border_effect = 'glow' WHERE glow_effect")


def downgrade() -> None:
    with op.batch_alter_table("user") as batch:
        batch.drop_column("border_effect")
