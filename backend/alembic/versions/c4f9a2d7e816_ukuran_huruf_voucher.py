"""ukuran huruf tabel voucher dan jumlah halaman (Tahap 26)

Revision ID: c4f9a2d7e816
Revises: b8e3f1a6c205
Create Date: 2026-12-08 16:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c4f9a2d7e816'
down_revision: Union[str, Sequence[str], None] = 'b8e3f1a6c205'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('documents', sa.Column('voucher_font_pt', sa.Numeric(precision=3, scale=1), nullable=True))
    op.add_column('documents', sa.Column('voucher_pages', sa.SmallInteger(), nullable=True))


def downgrade() -> None:
    op.drop_column('documents', 'voucher_pages')
    op.drop_column('documents', 'voucher_font_pt')
