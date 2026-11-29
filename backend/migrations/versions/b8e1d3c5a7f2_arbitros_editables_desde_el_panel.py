"""árbitros editables desde el panel

Revision ID: b8e1d3c5a7f2
Revises: 9c4e2f7a1b30
Create Date: 2026-11-28 10:00:00

Solo agrega `arbitros.activo` (por defecto verdadero): los árbitros que ya
existen siguen igual. Inactivo = no se ofrece para partidos nuevos pero se
conserva en las actas donde pitó.
"""
from alembic import op
import sqlalchemy as sa


revision = 'b8e1d3c5a7f2'
down_revision = '9c4e2f7a1b30'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('arbitros', schema=None) as batch_op:
        batch_op.add_column(sa.Column('activo', sa.Boolean(), server_default=sa.true(), nullable=False))


def downgrade():
    with op.batch_alter_table('arbitros', schema=None) as batch_op:
        batch_op.drop_column('activo')
