"""transação: conta fixa paga (paga)

Revision ID: b4e8c1d7a205
Revises: a8d2e5f1c3b7
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = 'b4e8c1d7a205'
down_revision: Union[str, Sequence[str], None] = 'a8d2e5f1c3b7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('transacoes') as batch:
        batch.add_column(sa.Column('paga', sa.Boolean(), nullable=False, server_default=sa.text('0')))


def downgrade() -> None:
    with op.batch_alter_table('transacoes') as batch:
        batch.drop_column('paga')
