"""assinatura: avatar (icone)

Revision ID: a8d2e5f1c3b7
Revises: f3a1c7e9b2d4
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = 'a8d2e5f1c3b7'
down_revision: Union[str, Sequence[str], None] = 'f3a1c7e9b2d4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('assinaturas') as batch:
        batch.add_column(sa.Column('icone', sa.String(length=16), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('assinaturas') as batch:
        batch.drop_column('icone')
