"""lanzamientos de 7m

Revision ID: 59c44cad47f9
Revises: b54ce9c38610
Create Date: 2026-12-15 19:06:43.765904

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '59c44cad47f9'
down_revision = 'b54ce9c38610'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('partidos', schema=None) as batch_op:
        batch_op.add_column(sa.Column('goles_7m_local', sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column('goles_7m_visitante', sa.Integer(), nullable=True))


def downgrade():
    with op.batch_alter_table('partidos', schema=None) as batch_op:
        batch_op.drop_column('goles_7m_visitante')
        batch_op.drop_column('goles_7m_local')
