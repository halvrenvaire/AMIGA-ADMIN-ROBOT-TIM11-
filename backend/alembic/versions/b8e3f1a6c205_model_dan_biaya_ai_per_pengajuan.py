"""model AI dan biaya per pengajuan (Tahap 25)

Revision ID: b8e3f1a6c205
Revises: a3d6f8b1c427
Create Date: 2026-12-08 14:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b8e3f1a6c205'
down_revision: Union[str, Sequence[str], None] = 'a3d6f8b1c427'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('extractions', sa.Column('ai_model', sa.String(length=150), nullable=True))
    op.add_column('extractions', sa.Column('ai_cost_usd', sa.Numeric(precision=12, scale=6), nullable=True))


def downgrade() -> None:
    op.drop_column('extractions', 'ai_cost_usd')
    op.drop_column('extractions', 'ai_model')
