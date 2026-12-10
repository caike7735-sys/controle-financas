"""assinatura: mês marcado como pago e parcelas

Revision ID: d1f3a9b27c10
Revises: c8631997fa7d
Create Date: 2026-12-10 10:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd1f3a9b27c10'
down_revision: Union[str, Sequence[str], None] = 'c8631997fa7d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('assinaturas', sa.Column('pago_mes', sa.String(length=7), nullable=True))
    op.add_column('assinaturas', sa.Column('parcelas', sa.SmallInteger(), nullable=True))
    op.add_column('assinaturas', sa.Column('parcela_inicio', sa.String(length=7), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('assinaturas') as batch_op:
        batch_op.drop_column('parcela_inicio')
        batch_op.drop_column('parcelas')
        batch_op.drop_column('pago_mes')
