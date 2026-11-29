"""camiseta opcional en jugadores

Revision ID: 7b2d9e4c1a55
Revises: 1673707c6cba
Create Date: 2026-11-27 10:00:00

Solo afloja una restricción: `jugadores.numero_camiseta` acepta NULL (jugador
sin número todavía, «s/n»). Los datos que ya existen no cambian. La unicidad
(equipo, camiseta) y el CHECK > 0 siguen igual: NULL no choca con NULL y el
CHECK con NULL no falla.

Bajarla exige que todos tengan número: si hay jugadores sin número, la bajada
falla a propósito en vez de inventarles uno.
"""
from alembic import op
import sqlalchemy as sa


revision = '7b2d9e4c1a55'
down_revision = '1673707c6cba'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('jugadores', schema=None) as batch_op:
        batch_op.alter_column('numero_camiseta', existing_type=sa.Integer(), nullable=True)


def downgrade():
    with op.batch_alter_table('jugadores', schema=None) as batch_op:
        batch_op.alter_column('numero_camiseta', existing_type=sa.Integer(), nullable=False)
