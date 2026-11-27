"""configuración editable desde el panel

Revision ID: 9c4e2f7a1b30
Revises: 7b2d9e4c1a55
Create Date: 2026-11-27 16:00:00

Solo agrega:
- 4 columnas en `config_inscripcion` con las reglas que antes eran constantes
  del código (mín./máx. jugadores, asistentes, equipos por cuenta). Nacen con
  los valores de siempre (7, 16, 2, 8): nada cambia hasta que alguien las edite.
- la tabla `config_sitio` (una fila): contacto, redes, datos del responsable
  para la política de privacidad y los ajustes del fixture. Vacía = se usan los
  valores de siempre. Con RLS como toda tabla nueva.
"""
from alembic import op
import sqlalchemy as sa


revision = '9c4e2f7a1b30'
down_revision = '7b2d9e4c1a55'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('config_inscripcion', schema=None) as batch_op:
        batch_op.add_column(sa.Column('min_jugadores', sa.Integer(), server_default='7', nullable=False))
        batch_op.add_column(sa.Column('max_jugadores', sa.Integer(), server_default='16', nullable=False))
        batch_op.add_column(sa.Column('max_asistentes', sa.Integer(), server_default='2', nullable=False))
        batch_op.add_column(sa.Column('max_inscripciones', sa.Integer(), server_default='8', nullable=False))

    op.create_table(
        'config_sitio',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('whatsapp', sa.String(length=30), nullable=True),
        sa.Column('email', sa.String(length=120), nullable=True),
        sa.Column('ubicacion', sa.String(length=120), nullable=True),
        sa.Column('youtube', sa.String(length=300), nullable=True),
        sa.Column('instagram', sa.String(length=300), nullable=True),
        sa.Column('facebook', sa.String(length=300), nullable=True),
        sa.Column('tiktok', sa.String(length=300), nullable=True),
        sa.Column('twitter', sa.String(length=300), nullable=True),
        sa.Column('responsable_nombre', sa.String(length=150), nullable=True),
        sa.Column('responsable_nit', sa.String(length=30), nullable=True),
        sa.Column('responsable_domicilio', sa.String(length=200), nullable=True),
        sa.Column('plazo_borrado', sa.String(length=200), nullable=True),
        sa.Column('fixture_ajustes', sa.Text(), nullable=True),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint('id'),
    )
    if op.get_bind().dialect.name == 'postgresql':
        op.execute('ALTER TABLE public.config_sitio ENABLE ROW LEVEL SECURITY')


def downgrade():
    op.drop_table('config_sitio')
    with op.batch_alter_table('config_inscripcion', schema=None) as batch_op:
        batch_op.drop_column('max_inscripciones')
        batch_op.drop_column('max_asistentes')
        batch_op.drop_column('max_jugadores')
        batch_op.drop_column('min_jugadores')
