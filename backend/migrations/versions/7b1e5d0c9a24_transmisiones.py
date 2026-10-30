"""transmisiones administrables desde el admin

Revision ID: 7b1e5d0c9a24
Revises: 3f6a9c2e1b47
Create Date: 2026-10-29 23:00:00

Antes los videos de /transmisiones estaban escritos en el código del frontend.
Como toda tabla nueva, nace con RLS activado (ver 3f6a9c2e1b47).
"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '7b1e5d0c9a24'
down_revision = '3f6a9c2e1b47'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'transmisiones',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('titulo', sa.String(length=150), nullable=False),
        sa.Column('youtube_id', sa.String(length=11), nullable=False),
        sa.Column('en_vivo', sa.Boolean(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint('id'),
    )
    if op.get_bind().dialect.name == 'postgresql':
        op.execute('ALTER TABLE public.transmisiones ENABLE ROW LEVEL SECURITY')


def downgrade():
    op.drop_table('transmisiones')
