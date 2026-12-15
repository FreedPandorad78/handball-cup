#!/usr/bin/env bash
# Backup lógico de la base. Ver docs/DB_BACKUP_RESTORE.md
#
#   ./backend/scripts/backup_diario.sh
#
# Pide la URL de la base sin mostrarla (así la contraseña no queda en el
# historial de la terminal). También sirve con DATABASE_URL ya exportada.
#
set -euo pipefail

PGBIN="${PGBIN:-/Library/PostgreSQL/17/bin}"
DEST="${BACKUP_DIR:-$HOME/Backups/handball}"
RETENCION_DIAS="${RETENCION_DIAS:-14}"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "Pega la URL de la base (Supabase → Connect → URI). No se ve al pegar:"
  read -rs DATABASE_URL
  echo
fi
if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: falta la URL de la base" >&2
  exit 1
fi

# La URL de la app (Render) viene como postgresql+psycopg2://: pg_dump no la entiende.
DATABASE_URL="${DATABASE_URL/+psycopg2/}"

mkdir -p "$DEST"
ARCHIVO="$DEST/handball_$(date +%Y%m%d_%H%M).dump"

"$PGBIN/pg_dump" \
  --dbname="$DATABASE_URL" \
  --format=custom \
  --no-owner --no-privileges \
  --file="$ARCHIVO"

# Un respaldo que no se puede leer no sirve: se comprueba al momento.
TABLAS=$("$PGBIN/pg_restore" --list "$ARCHIVO" | grep -c "TABLE DATA" || true)
if [[ "$TABLAS" -eq 0 ]]; then
  echo "ERROR: el respaldo quedó vacío o dañado: $ARCHIVO" >&2
  exit 1
fi
echo "Backup creado: $ARCHIVO ($(du -h "$ARCHIVO" | cut -f1), $TABLAS tablas con datos)"

# Conserva solo los últimos N días
find "$DEST" -name 'handball_*.dump' -mtime +"$RETENCION_DIAS" -delete
echo "Backups conservados: $(find "$DEST" -name 'handball_*.dump' | wc -l | tr -d ' ')"
