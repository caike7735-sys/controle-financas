"""categoria: avatar (icone)

Revision ID: f3a1c7e9b2d4
Revises: e7b2c4d9f501
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = 'f3a1c7e9b2d4'
down_revision: Union[str, Sequence[str], None] = 'e7b2c4d9f501'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('categorias') as batch:
        batch.add_column(sa.Column('icone', sa.String(length=16), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('categorias') as batch:
        batch.drop_column('icone')
