"""give pictures an address

Every picture gets the random ``key`` its address is made of. Entries without a picture keep none, and
so do the paths of the oldest rows, whose files the app no longer serves.

Revision ID: c41d8e0b7a35
Revises: 5c1f0a7e2b93
Create Date: 2026-12-23
"""

import secrets
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "c41d8e0b7a35"
down_revision: str | None = "5c1f0a7e2b93"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLE = "profile_picture_history"
INDEX = "ix_profile_picture_history_key"


def upgrade() -> None:
    connection = op.get_bind()
    if "key" not in {column["name"] for column in sa.inspect(connection).get_columns(TABLE)}:
        op.add_column(TABLE, sa.Column("key", sa.String(), nullable=True))
        op.create_index(INDEX, TABLE, ["key"], unique=True)
    pictures = sa.table(TABLE, sa.column("id"), sa.column("profile_picture"), sa.column("key"))
    unnamed = sa.select(pictures.c.id).where(
        pictures.c.key.is_(None), pictures.c.profile_picture.startswith("data:image/")
    )
    for (picture_id,) in connection.execute(unnamed).all():
        connection.execute(pictures.update().where(pictures.c.id == picture_id).values(key=secrets.token_urlsafe(16)))


def downgrade() -> None:
    op.drop_index(INDEX, TABLE)
    op.drop_column(TABLE, "key")
