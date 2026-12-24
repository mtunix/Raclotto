"""add private events

An event gains ``only_for_user_id``, the one user who may see it. Every event from before keeps null:
the whole session saw it. The downgrade deletes the private ones, since an older release shows any event to everybody.

Revision ID: a4c9d2e71b36
Revises: f3a7c25e9b41
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a4c9d2e71b36"
down_revision: str | None = "f3a7c25e9b41"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ONLY_FOR = "fk_event_only_for_user_id_user"


def upgrade() -> None:
    if "only_for_user_id" in {column["name"] for column in sa.inspect(op.get_bind()).get_columns("event")}:
        return
    with op.batch_alter_table("event") as batch:
        batch.add_column(sa.Column("only_for_user_id", sa.Integer(), nullable=True))
        batch.create_foreign_key(ONLY_FOR, "user", ["only_for_user_id"], ["id"])


def downgrade() -> None:
    op.execute(
        "DELETE FROM user_event_dismissals WHERE event_id IN (SELECT id FROM event WHERE only_for_user_id IS NOT NULL)"
    )
    op.execute("DELETE FROM event WHERE only_for_user_id IS NOT NULL")
    with op.batch_alter_table("event") as batch:
        batch.drop_constraint(ONLY_FOR, type_="foreignkey")
        batch.drop_column("only_for_user_id")
