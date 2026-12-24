"""mark clean profile pictures

Every picture stored so far counts as not cleaned; the app cleans those at its next start
(`ProfilePictures.clean_stored`), since that takes the app's own code. This revision being due makes the
copy of the database from before (ADR 0011).

Revision ID: d94b6f2c8e17
Revises: e5b1d94c7f20
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "d94b6f2c8e17"
down_revision: str | None = "e5b1d94c7f20"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLE = "profile_picture_history"


def upgrade() -> None:
    if "is_clean" in {column["name"] for column in sa.inspect(op.get_bind()).get_columns(TABLE)}:
        return
    op.add_column(TABLE, sa.Column("is_clean", sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade() -> None:
    op.drop_column(TABLE, "is_clean")
