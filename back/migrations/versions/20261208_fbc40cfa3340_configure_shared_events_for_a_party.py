"""configure shared events for a party

An event config gains ``party_id``: a party's own config of a shared event type, which overrides
its sessions' and the global one. Like the earlier revisions, it leaves the column alone where an
unstamped database built by create_all already has it.

Revision ID: fbc40cfa3340
Revises: 8fa8e8e8aee6
Create Date: 2026-12-08
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "fbc40cfa3340"
down_revision: str | None = "8fa8e8e8aee6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

PARTY = "fk_event_config_party_id_party"


def upgrade() -> None:
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("event_config")}
    if "party_id" not in columns:
        with op.batch_alter_table("event_config") as batch:
            batch.add_column(sa.Column("party_id", sa.Integer(), nullable=True))
            batch.create_foreign_key(PARTY, "party", ["party_id"], ["id"])


def downgrade() -> None:
    with op.batch_alter_table("event_config") as batch:
        batch.drop_constraint(PARTY, type_="foreignkey")
        batch.drop_column("party_id")
