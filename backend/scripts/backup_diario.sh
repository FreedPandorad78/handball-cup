#!/usr/bin/env bash
# Backup lógico de la base. Ver docs/DB_BACKUP_RESTORE.md
#
#   DATABASE_URL='postgresql://...' ./backend/scripts/backup_diario.sh
#
set -euo pipefail

PGBIN="${PGBIN:-/Library/PostgreSQL/17/bin}"
DEST="${BACKUP_DIR:-$HOME/Backups/handball}"
RETENCION_DIAS="${RETENCION_DIAS:-14}"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: falta DATABASE_URL" >&2
  exit 1
fi

mkdir -p "$DEST"
ARCHIVO="$DEST/handball_$(date +%Y%m%d_%H%M).dump"

"$PGBIN/pg_dump" \
  --dbname="$DATABASE_URL" \
  --format=custom \
  --no-owner --no-privileges \
  --file="$ARCHIVO"

echo "Backup creado: $ARCHIVO ($(du -h "$ARCHIVO" | cut -f1))"

# Conserva solo los últimos N días
find "$DEST" -name 'handball_*.dump' -mtime +"$RETENCION_DIAS" -delete
echo "Backups conservados: $(find "$DEST" -name 'handball_*.dump' | wc -l | tr -d ' ')"
