"""códigos para redefinir senha

Revision ID: e7b2c4d9f501
Revises: d1f3a9b27c10
Create Date: 2026-12-15 12:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'e7b2c4d9f501'
down_revision: Union[str, Sequence[str], None] = 'd1f3a9b27c10'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'codigos_senha',
        sa.Column('usuario_id', sa.Uuid(), nullable=False),
        sa.Column('codigo_hash', sa.String(length=255), nullable=False),
        sa.Column('expira_em', sa.DateTime(), nullable=False),
        sa.Column('tentativas', sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(['usuario_id'], ['usuarios.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('usuario_id'),
    )


def downgrade() -> None:
    op.drop_table('codigos_senha')
