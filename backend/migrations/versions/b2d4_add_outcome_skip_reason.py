"""add outcome skip reason

Revision ID: b2d4skipreason
Revises: a1c3add0cured
"""
import sqlalchemy as sa
from alembic import op

revision = "b2d4skipreason"
down_revision = "a1c3add0cured"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("outcomes", sa.Column("skip_reason", sa.String(length=20), nullable=True))


def downgrade() -> None:
    op.drop_column("outcomes", "skip_reason")
