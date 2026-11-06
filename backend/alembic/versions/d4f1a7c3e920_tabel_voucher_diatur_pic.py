"""tabel voucher diatur PIC (Tahap 20)

Revision ID: d4f1a7c3e920
Revises: c9e4a8b2d1f7
Create Date: 2026-11-06 09:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = 'd4f1a7c3e920'
down_revision: Union[str, Sequence[str], None] = 'c9e4a8b2d1f7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('documents', sa.Column('voucher_rows', postgresql.JSONB(astext_type=sa.Text()), nullable=True))


def downgrade() -> None:
    op.drop_column('documents', 'voucher_rows')
