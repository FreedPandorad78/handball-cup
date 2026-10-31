"""activar RLS en las tablas publicas (Supabase)

Revision ID: 3f6a9c2e1b47
Revises: ec0f24438ec4
Create Date: 2026-10-22 12:00:00

Supabase expone el esquema `public` por su Data API (PostgREST) a los roles
`anon` y `authenticated`. Esta app no usa esa API: el backend entra directo
como `postgres`, que es dueño de las tablas y tiene BYPASSRLS, así que RLS no
le afecta. Activar RLS sin políticas deja a esos roles sin acceso a ninguna
fila, aunque alguien vuelva a encender la Data API.

Solo aplica en PostgreSQL; en SQLite no hace nada.
OJO: las tablas que se creen en migraciones futuras necesitan su propio
`ENABLE ROW LEVEL SECURITY`.
"""
from alembic import op


# revision identifiers, used by Alembic.
revision = '3f6a9c2e1b47'
down_revision = 'ec0f24438ec4'
branch_labels = None
depends_on = None


TABLAS = (
    'actividades_agenda',
    'alembic_version',
    'arbitros',
    'equipos',
    'eventos',
    'galeria_fotos',
    'jugadores',
    'partido_arbitros',
    'partido_planilleros',
    'partidos',
    'planilleros',
    'tiempos_muertos',
)


def _es_postgres():
    return op.get_bind().dialect.name == 'postgresql'


def upgrade():
    if not _es_postgres():
        return
    for tabla in TABLAS:
        op.execute(f'ALTER TABLE public.{tabla} ENABLE ROW LEVEL SECURITY')


def downgrade():
    if not _es_postgres():
        return
    for tabla in TABLAS:
        op.execute(f'ALTER TABLE public.{tabla} DISABLE ROW LEVEL SECURITY')
