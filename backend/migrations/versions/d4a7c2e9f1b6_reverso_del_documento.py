"""foto del reverso del documento

Revision ID: d4a7c2e9f1b6
Revises: b8e1d3c5a7f2
Create Date: 2026-11-30 10:00:00

Solo agrega `inscripcion_personas.foto_reverso_key` (vacía). En la tarjeta de
identidad y la cédula la fecha de nacimiento está atrás: se pide esa foto
para TI, CC y CE.
"""
from alembic import op
import sqlalchemy as sa


revision = 'd4a7c2e9f1b6'
down_revision = 'b8e1d3c5a7f2'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('inscripcion_personas', schema=None) as batch_op:
        batch_op.add_column(sa.Column('foto_reverso_key', sa.String(length=200), nullable=True))


def downgrade():
    with op.batch_alter_table('inscripcion_personas', schema=None) as batch_op:
        batch_op.drop_column('foto_reverso_key')
