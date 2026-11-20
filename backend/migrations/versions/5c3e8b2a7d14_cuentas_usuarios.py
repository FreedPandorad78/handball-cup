"""cuentas del panel: organizadores, delegados y estadísticas

Revision ID: 5c3e8b2a7d14
Revises: 7b1e5d0c9a24
Create Date: 2026-11-19 12:00:00

Tabla nueva y aislada: no toca `planilleros` ni ninguna otra. Como toda tabla
nueva, nace con RLS activado (ver 3f6a9c2e1b47).
"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '5c3e8b2a7d14'
down_revision = '7b1e5d0c9a24'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'usuarios',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('nombre', sa.String(length=150), nullable=False),
        sa.Column('username', sa.String(length=80), nullable=False),
        sa.Column('password_hash', sa.String(length=255), nullable=False),
        sa.Column(
            'rol',
            sa.Enum(
                'ORGANIZADOR',
                'DELEGADO',
                'ESTADISTICAS',
                name='rolusuarioenum',
                native_enum=False,
                length=20,
            ),
            nullable=False,
        ),
        sa.Column('activo', sa.Boolean(), server_default='1', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('username'),
    )
    if op.get_bind().dialect.name == 'postgresql':
        op.execute('ALTER TABLE public.usuarios ENABLE ROW LEVEL SECURITY')


def downgrade():
    op.drop_table('usuarios')
