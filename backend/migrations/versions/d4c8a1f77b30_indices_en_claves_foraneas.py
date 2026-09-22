"""indices en las claves foraneas

PostgreSQL no indexa las FK automáticamente (a diferencia de MySQL). Sin estos
índices, cada `filter_by(partido_id=...)` es un seq scan sobre la tabla entera.
Pesa sobre todo en `eventos`: registrar un solo gol dispara 4-6 consultas de ese
tipo (recálculo del marcador, conteo de exclusiones, amonestaciones y orden del
gol), y la tabla solo crece durante el torneo.

Revision ID: d4c8a1f77b30
Revises: b7d41e9c0a52
Create Date: 2026-09-10 11:30:00.000000

"""
from alembic import op


# revision identifiers, used by Alembic.
revision = 'd4c8a1f77b30'
down_revision = 'b7d41e9c0a52'
branch_labels = None
depends_on = None

# (tabla, columna) -> el nombre del índice se deriva igual en upgrade y downgrade.
INDICES = [
    ("eventos", "partido_id"),
    ("eventos", "jugador_id"),
    ("eventos", "equipo_id"),
    ("tiempos_muertos", "partido_id"),
    ("tiempos_muertos", "equipo_id"),
    ("partidos", "equipo_local_id"),
    ("partidos", "equipo_visitante_id"),
    ("partidos", "fecha"),
    ("jugadores", "equipo_id"),
    ("partido_planilleros", "planillero_id"),
]


def _nombre(tabla, columna):
    return f"ix_{tabla}_{columna}"


def upgrade():
    for tabla, columna in INDICES:
        op.create_index(_nombre(tabla, columna), tabla, [columna])


def downgrade():
    for tabla, columna in reversed(INDICES):
        op.drop_index(_nombre(tabla, columna), table_name=tabla)
