"""store stars as decimals

The Integer column held whole stars as integers and half stars as they were sent.

Revision ID: cbe26c071f53
Revises: c41d8e0b7a35
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "cbe26c071f53"
down_revision: str | None = "c41d8e0b7a35"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    columns = {column["name"]: column["type"] for column in sa.inspect(op.get_bind()).get_columns("rating")}
    if not isinstance(columns["rating"], sa.Float):
        with op.batch_alter_table("rating") as batch:
            batch.alter_column("rating", existing_type=sa.Integer(), type_=sa.Float(), existing_nullable=False)


def downgrade() -> None:
    """Leaves the column: casting back would cut half stars, and older versions read decimals too."""
