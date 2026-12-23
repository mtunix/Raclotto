"""keep unchecked ingredients from whoever avoids an allergen

Ingredients and users gain ``nuts``, ``egg`` and ``shellfish``, and ingredients ``allergens_checked``. Every
stored ingredient counts as unchecked: nobody can tell a "contains none" from a box nobody looked at. What it
contains stays. ``label_since`` says since when a label is what it is; for stored ones that is before any pan.
Every user counts as tolerating the three new allergens, since nobody asked them;
``allergen_notice_due`` makes the app tell each of them once.

Plain ``ADD COLUMN``: a batch would rebuild ``ingredient`` and may lose its check constraints.

Revision ID: a7d3f09c5b12
Revises: 7d2b9e4f6a18
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a7d3f09c5b12"
down_revision: str | None = "7d2b9e4f6a18"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

NEW_ALLERGENS = ("nuts", "egg", "shellfish")
COLUMNS = [
    *(("ingredient", name, sa.Boolean(), sa.false()) for name in (*NEW_ALLERGENS, "allergens_checked")),
    ("ingredient", "label_since", sa.DateTime(), sa.text("'1970-01-01 00:00:00'")),
    *(("user", name, sa.Boolean(), sa.true()) for name in NEW_ALLERGENS),
    ("user", "allergen_notice_due", sa.Boolean(), sa.false()),
]


def _columns(table: str) -> set[str]:
    return {column["name"] for column in sa.inspect(op.get_bind()).get_columns(table)}


def upgrade() -> None:
    existing = {table: _columns(table) for table in ("ingredient", "user")}
    for table, name, kind, default in COLUMNS:
        if name not in existing[table]:
            op.add_column(table, sa.Column(name, kind, nullable=False, server_default=default))
    op.execute(sa.text("UPDATE user SET allergen_notice_due = 1"))


def downgrade() -> None:
    for table, name, _, _ in COLUMNS:
        op.drop_column(table, name)
