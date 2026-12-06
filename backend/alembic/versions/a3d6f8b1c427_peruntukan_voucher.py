"""peruntukan voucher di kop (Tahap 23)

Revision ID: a3d6f8b1c427
Revises: e7b2c5d8f031
Create Date: 2026-12-06 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a3d6f8b1c427'
down_revision: Union[str, Sequence[str], None] = 'e7b2c5d8f031'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('documents', sa.Column('purpose', sa.String(length=300), nullable=True))


def downgrade() -> None:
    op.drop_column('documents', 'purpose')
