"""mesa de planilleros (2 por partido) e idempotencia de eventos

Revision ID: b7d41e9c0a52
Revises: e90762ba5388
Create Date: 2026-09-10 10:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'b7d41e9c0a52'
down_revision = 'e90762ba5388'
branch_labels = None
depends_on = None


def upgrade():
    # Mesa de control: 1 anotador + 1 cronometrista por partido. La única sobre
    # (partido_id, rol) es la que impide dos personas en el mismo puesto.
    op.create_table(
        'partido_planilleros',
        sa.Column('partido_id', sa.Integer(), nullable=False),
        sa.Column('planillero_id', sa.Integer(), nullable=False),
        sa.Column('rol', sa.String(length=20), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(['partido_id'], ['partidos.id'], ),
        sa.ForeignKeyConstraint(['planillero_id'], ['planilleros.id'], ),
        sa.PrimaryKeyConstraint('partido_id', 'planillero_id'),
        sa.UniqueConstraint('partido_id', 'rol', name='uq_partido_rol_mesa'),
    )

    # Idempotencia de los registros hechos desde la cancha: un reintento tras un
    # corte de red reenvía la misma clave y no duplica el gol.
    with op.batch_alter_table('eventos') as batch:
        batch.add_column(sa.Column('client_event_id', sa.String(length=64), nullable=True))
        batch.create_unique_constraint(
            'uq_evento_client_event_id', ['partido_id', 'client_event_id']
        )

    with op.batch_alter_table('tiempos_muertos') as batch:
        batch.add_column(sa.Column('client_event_id', sa.String(length=64), nullable=True))
        batch.create_unique_constraint(
            'uq_tm_client_event_id', ['partido_id', 'client_event_id']
        )


def downgrade():
    with op.batch_alter_table('tiempos_muertos') as batch:
        batch.drop_constraint('uq_tm_client_event_id', type_='unique')
        batch.drop_column('client_event_id')

    with op.batch_alter_table('eventos') as batch:
        batch.drop_constraint('uq_evento_client_event_id', type_='unique')
        batch.drop_column('client_event_id')

    op.drop_table('partido_planilleros')
