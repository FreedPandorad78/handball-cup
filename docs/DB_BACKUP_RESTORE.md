# Backups y restauración — PostgreSQL

Guía operativa para la base del Medellín Handball Cup.

> **Por qué existe este documento:** el 2026-08-04 se perdió la base de
> desarrollo porque vivía en `/tmp/hb.db` y macOS limpia `/tmp` en cada
> arranque. Un motor gestionado (Supabase) evita ese fallo, pero **no** protege
> contra un borrado accidental desde el panel admin. Para eso están los backups.

Todos los comandos asumen el cliente de PostgreSQL 17 instalado en macOS:

```bash
export PGBIN=/Library/PostgreSQL/17/bin
```

---

## 1. Backup lógico (`pg_dump`)

### Formato custom — recomendado

Comprimido, y permite restaurar tablas sueltas.

```bash
mkdir -p backend/backups

$PGBIN/pg_dump \
  --dbname="$DATABASE_URL" \
  --format=custom \
  --no-owner --no-privileges \
  --file="backend/backups/handball_$(date +%Y%m%d_%H%M).dump"
```

### Formato SQL plano — para inspeccionar o versionar

```bash
$PGBIN/pg_dump --dbname="$DATABASE_URL" --format=plain --no-owner \
  --file="backend/backups/handball_$(date +%Y%m%d_%H%M).sql"
```

### Solo datos (sin esquema)

Útil para recargar datos sobre un esquema ya migrado:

```bash
$PGBIN/pg_dump --dbname="$DATABASE_URL" --data-only --format=custom \
  --file="backend/backups/datos_$(date +%Y%m%d_%H%M).dump"
```

> `backend/backups/` está en `.gitignore`. **Nunca** commitees un dump: contiene
> los hashes de contraseña de los planilleros.

---

## 2. Restauración

### Desde formato custom (`pg_restore`)

```bash
# Base nueva y vacía
$PGBIN/createdb -h localhost -U postgres handball_cup_restore

$PGBIN/pg_restore \
  --dbname="postgresql://postgres@localhost:5432/handball_cup_restore" \
  --no-owner --no-privileges \
  backend/backups/handball_20260804_1030.dump
```

### Sobrescribir una base existente

`--clean --if-exists` borra los objetos antes de recrearlos. **Destructivo:**
confirmá que apuntás a la base correcta antes de ejecutarlo.

```bash
$PGBIN/pg_restore --dbname="$DATABASE_URL" \
  --clean --if-exists --no-owner --no-privileges \
  backend/backups/handball_20260804_1030.dump
```

### Desde SQL plano (`psql`)

```bash
$PGBIN/psql --dbname="$DATABASE_URL" -f backend/backups/handball_20260804_1030.sql
```

### Verificar que la restauración quedó bien

```bash
$PGBIN/psql --dbname="$DATABASE_URL" -c "
  select 'equipos'  t, count(*) from equipos
  union all select 'jugadores', count(*) from jugadores
  union all select 'partidos',  count(*) from partidos
  union all select 'eventos',   count(*) from eventos;"

# La revisión de Alembic debe coincidir con el código desplegado
$PGBIN/psql --dbname="$DATABASE_URL" -c "select version_num from alembic_version;"
cd backend && flask --app run:app db current
```

---

## 3. Frecuencia recomendada

| Cuándo | Qué | Retención |
| ------ | --- | --------- |
| **Diario, automático** | Backup del proveedor (Supabase) | según plan |
| **Diario, propio** | `pg_dump` custom a disco externo o nube | 14 días |
| **Semanal, manual** | `pg_dump` + **prueba de restauración en staging** | 8 semanas |
| **Antes de cada deploy con migraciones** | `pg_dump` | hasta validar el deploy |
| **Antes y después de cada jornada del torneo** | `pg_dump` | permanente |

La fila crítica es la última. Durante el torneo, las planillas se cargan en vivo
y **no se pueden reconstruir**: el partido ya terminó. Dos dumps por jornada
cuestan 30 segundos.

### Script diario (cron)

```bash
#!/usr/bin/env bash
# backend/scripts/backup_diario.sh
set -euo pipefail
export PGBIN=/Library/PostgreSQL/17/bin
DEST="$HOME/Backups/handball"; mkdir -p "$DEST"

"$PGBIN/pg_dump" --dbname="$DATABASE_URL" --format=custom --no-owner \
  --file="$DEST/handball_$(date +%Y%m%d_%H%M).dump"

# Conserva 14 días
find "$DEST" -name 'handball_*.dump' -mtime +14 -delete
```

```bash
chmod +x backend/scripts/backup_diario.sh
crontab -e
# Todos los días a las 02:00
0 2 * * * DATABASE_URL='postgresql://...' /Users/davidorozco/handball-cup/backend/scripts/backup_diario.sh
```

---

## 4. Prueba de restauración en staging — obligatoria

**Un backup no probado no es un backup.** Una vez por semana, y siempre antes
del torneo:

1. Tomar el dump más reciente de producción.
2. Restaurarlo sobre la base de **staging** (nunca sobre producción):
   ```bash
   $PGBIN/pg_restore --dbname="$DATABASE_URL_STAGING" \
     --clean --if-exists --no-owner backend/backups/<dump-mas-reciente>.dump
   ```
3. Verificar el esquema:
   ```bash
   FLASK_ENV=staging flask --app run:app db current   # debe estar en head
   ```
4. Validar por API contra staging:
   - `GET /api/v1/health/db` → `{"status":"ok","dialect":"postgresql"}`
   - login ADMIN y login PLANILLERO
   - `GET /api/v1/estadisticas/posiciones?categoria=CADETE_MASCULINO&grupo=A`
   - `GET /api/v1/partidos/<id>/detalle` de un partido FINALIZADO
5. Anotar fecha y resultado. Si algo falla, el backup no sirve: revisar el
   procedimiento antes de que haga falta de verdad.

---

## 5. Errores frecuentes

| Síntoma | Causa | Solución |
| ------- | ----- | -------- |
| `role "postgres" does not exist` al restaurar | El dump trae dueños que no existen en destino | Usar `--no-owner --no-privileges` |
| `relation already exists` | La base destino no estaba vacía | `--clean --if-exists`, o restaurar sobre base nueva |
| Restauración OK pero la app falla | Revisión de Alembic distinta a la del código | `flask db upgrade` tras restaurar |
| `pg_dump: server version mismatch` | Cliente más viejo que el servidor | Usar el `pg_dump` de PG 17 (`$PGBIN`) |
