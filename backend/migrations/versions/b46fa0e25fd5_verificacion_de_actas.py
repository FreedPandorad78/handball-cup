"""verificacion de actas

Revision ID: b46fa0e25fd5
Revises: 59c44cad47f9
Create Date: 2026-12-15 19:56:29.701274

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'b46fa0e25fd5'
down_revision = '59c44cad47f9'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('partidos', schema=None) as batch_op:
        batch_op.add_column(sa.Column('verificacion', sa.String(length=20), nullable=True))
        batch_op.add_column(sa.Column('verificacion_nota', sa.String(length=500), nullable=True))
        batch_op.add_column(sa.Column('verificado_por', sa.String(length=150), nullable=True))
        batch_op.add_column(sa.Column('verificado_en', sa.DateTime(timezone=True), nullable=True))
        batch_op.create_index(batch_op.f('ix_partidos_verificacion'), ['verificacion'], unique=False)


def downgrade():
    with op.batch_alter_table('partidos', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_partidos_verificacion'))
        batch_op.drop_column('verificado_en')
        batch_op.drop_column('verificado_por')
        batch_op.drop_column('verificacion_nota')
        batch_op.drop_column('verificacion')
