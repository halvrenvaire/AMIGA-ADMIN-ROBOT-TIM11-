"""cara hitung PPh per voucher dan pengaturan lampiran global (Tahap 21)

Revision ID: e7b2c5d8f031
Revises: d4f1a7c3e920
Create Date: 2026-11-06 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = 'e7b2c5d8f031'
down_revision: Union[str, Sequence[str], None] = 'd4f1a7c3e920'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('documents', sa.Column('pph_method', sa.String(length=10), nullable=False,
                                         server_default='deduct'))
    op.add_column('documents', sa.Column('attachment_settings', postgresql.JSONB(astext_type=sa.Text()),
                                         nullable=True))
    # Voucher yang salah satu buktinya sudah "ditambahkan" (Tahap 20) ikut cara hitung itu
    op.execute("""UPDATE documents d SET pph_method = 'add' WHERE EXISTS (
                      SELECT 1 FROM document_files f WHERE f.document_id = d.id
                      AND f.data -> 'tax' ->> 'method' = 'add')""")


def downgrade() -> None:
    op.drop_column('documents', 'attachment_settings')
    op.drop_column('documents', 'pph_method')
