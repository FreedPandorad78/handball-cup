# Checklist de despliegue — Medellín Handball Cup

Orden obligatorio: **local → staging → producción**. No se despliega a producción
nada que no haya pasado por staging.

---

## 0. Local (PostgreSQL) — una sola vez

```bash
export PGBIN=/Library/PostgreSQL/17/bin

# 1) Crear la base
$PGBIN/createdb -h localhost -U postgres handball_cup

# 2) Configurar el entorno
cd backend
cp .env.development.example .env.development
#    → editar DATABASE_URL con tu contraseña de PostgreSQL

# 3) Migrar y sembrar
./venv/bin/flask --app run:app db upgrade
./venv/bin/flask --app run:app seed-all

# 4) Verificar
./venv/bin/flask --app run:app run --debug --port 5001
curl http://localhost:5001/api/v1/health/db
#    → {"database":"ok","dialect":"postgresql","status":"ok"}
```

> El puerto 5001 no es capricho: AirPlay Receiver de macOS ocupa el 5000.

### Correr los tests contra PostgreSQL

```bash
$PGBIN/createdb -h localhost -U postgres handball_cup_test

TEST_DATABASE_URL="postgresql://postgres:TU_PASSWORD@localhost:5432/handball_cup_test" \
  ./venv/bin/python -m pytest tests/ -q
```

---

## 1. Crear la base PostgreSQL (Supabase)

- [ ] Proyecto de **staging** creado
- [ ] Proyecto de **producción** creado (separado, nunca compartir base)
- [ ] Copiar la connection string del **Session pooler** de cada uno
      (botón «Connect» → *Session pooler*: host `*.pooler.supabase.com`,
      puerto `5432`, usuario `postgres.<ref-del-proyecto>`)
- [ ] Apagar la **Data API** en cada proyecto (Integrations → Data API →
      «Enable Data API» en off). La app no la usa: el backend entra directo
      por el pooler. Encendida, cualquiera con la llave `anon` podría leer y
      escribir las tablas sin pasar por Flask.
- [ ] Después de migrar, el Security Advisor no debe mostrar avisos
      «RLS Disabled in Public». La migración `3f6a9c2e1b47` activa RLS en
      todas las tablas. **Toda tabla nueva** necesita en su migración un
      `ALTER TABLE public.<tabla> ENABLE ROW LEVEL SECURITY` (solo en Postgres).

### 1.1 Bucket de fotos de la inscripción (Storage)

- [ ] En cada proyecto: **Storage → New bucket**, nombre `inscripciones`,
      **Public bucket APAGADO** (privado). Guarda fotos de documentos de
      menores: nunca público.
- [ ] Límite de tamaño del bucket: 2 MB (las fotos llegan ya achicadas a
      ~50-300 KB) y tipos permitidos `image/jpeg`.
- [ ] En Render: `SUPABASE_URL` (`https://<ref>.supabase.co`) y
      `SUPABASE_SERVICE_KEY` (Settings → API Keys → llave **secreta**). Esa
      llave salta RLS: va solo en el backend, **nunca** en Vercel.
- [ ] Respaldo: `pg_dump` no incluye los archivos de Storage. Antes de borrar
      un proyecto o al cerrar el torneo, descargar el bucket.

> **No uses la «Direct connection».** En Supabase es solo IPv6 y Render solo
> sale por IPv4: el deploy falla al conectar. El *Transaction pooler* (puerto
> 6543) tampoco tiene IPv4 gratis. El Session pooler sí, sin costo.

---

## 2. Configurar variables de entorno

En el panel de Render (**no** en archivos dentro del servidor).

> **Blueprint:** el archivo está en `backend/render.yaml`, no en la raíz del
> repo. Al crear el Blueprint en Render, indicá esa ruta. Ya declara
> `rootDir: backend`, la versión de Python y las migraciones en el build.

> **Plan de Render:** el plan `free` duerme el servicio tras ~15 min sin
> tráfico y despertarlo tarda cerca de un minuto. En pleno torneo eso es el
> primer planillero de la mañana esperando frente a la cancha. Producción debe
> estar en plan pago los días de competencia.

| Variable | Obligatoria | Nota |
| -------- | ----------- | ---- |
| `FLASK_ENV` | Sí | `staging` o `production` |
| `PYTHON_VERSION` | Sí | `3.12.13` (ya en render.yaml). Sin fijarla Render usa 3.14 y el build falla |
| `DATABASE_URL` | Sí | La app no arranca sin ella |
| `SECRET_KEY` | Sí | `generateValue: true` en render.yaml |
| `JWT_SECRET_KEY` | Sí | idem |
| `ADMIN_USERNAME` | Sí | |
| `ADMIN_PASSWORD` | Sí | fuerte, distinto entre staging y prod |
| `CORS_ORIGINS` | Sí en la práctica | dominio de Vercel. **Nunca `*`** |
| `DB_POOL_SIZE` | No | 10 en `render.yaml`: al menos tantas como hilos de gunicorn |
| `SEED_PLANILLERO_*` | No | **no usar en producción** |
| `OCULTAR_DATOS_DEMO` | Ver §4.1 | `1` para dejar de servir los datos de la demo |
| `JWT_EXPIRES_SECONDS` | No | 12 h por defecto (una jornada de torneo) |
| `LOGIN_MAX_INTENTOS` | No | 10 fallos por (IP, usuario) antes del 429 |
| `LOGIN_VENTANA_SEGUNDOS` | No | 300 |
| `CLIENT_IP_HEADER` | No | `CF-Connecting-IP` por defecto en staging/prod: la IP real detrás de Cloudflare. **Nunca** `X-Forwarded-For` |
| `TZ_TORNEO` | No | `America/Bogota` por defecto |

- [ ] Variables cargadas en staging
- [ ] Variables cargadas en producción
- [ ] `CORS_ORIGINS` apunta al dominio real del frontend
- [ ] Frontend: `VITE_API_URL=https://<backend>/api/v1` en Vercel

> La app valida al arrancar: si falta `DATABASE_URL`, `SECRET_KEY`,
> `JWT_SECRET_KEY`, `ADMIN_USERNAME` o `ADMIN_PASSWORD` en staging/producción,
> falla con un mensaje explícito en vez de arrancar mal configurada.

---

## 3. Correr migraciones

Corren solas en cada deploy: el `buildCommand` de `render.yaml` termina con
`flask --app run:app db upgrade`. Si una migración falla, el build falla y
Render deja viva la versión anterior.

> No se usa `preDeployCommand` porque no existe en el plan free, y el Shell de
> Render (para correrlas a mano) tampoco. Por eso van en el build.

- [ ] Staging en `head`
- [ ] Producción en `head`
- [ ] `curl $API/health/db` devuelve 200 con `"migraciones": "al día"`
- [ ] **Backup previo** si el deploy trae migraciones (ver `DB_BACKUP_RESTORE.md`)

---

## 4. Correr el seed

En el plan free no hay Shell en Render: las semillas y los comandos de
mantenimiento (`limpiar-demo`, `validar-datos`) se corren **desde tu máquina**,
apuntando a la base de Supabase.

```bash
cd backend
# Una sola vez: archivo local (ignorado por git) con la DATABASE_URL del
# Session pooler y el resto de variables. Usá la plantilla de cada entorno.
cp .env.production.example .env.production   # o .env.staging.example → .env.staging

FLASK_ENV=production ./venv/bin/flask --app run:app seed-all   # o FLASK_ENV=staging
```

Con `FLASK_ENV=production` solo se carga `.env.production`, **no**
`.env.development`. Así el `SEED_PLANILLERO_*` de desarrollo no crea un usuario
con clave conocida en producción.

Idempotente: se puede repetir sin duplicar. Crea equipos 2023 y árbitros; el
planillero solo si `SEED_PLANILLERO_*` está definido (no lo definas en prod).

- [ ] Staging sembrado
- [ ] Producción sembrada
- [ ] Categorías reportadas: las 4 (Cadete M/F, Infantil M/F)

### 4.1 Datos de la demo — ANTES de abrir el sitio al público

La base de la demo trae equipos, jugadores y partidos inventados marcados con
`origen='seed_demo'`. Si quedan visibles, la tabla de posiciones y los
goleadores mezclan resultados falsos con los reales.

```bash
flask --app run:app limpiar-demo              # simula: muestra qué borraría
flask --app run:app limpiar-demo --confirmar  # borra de verdad
```

`limpiar-demo` aborta si algún partido **real** usa equipos de la demo, y te
dice cuáles: corregí esos partidos antes de insistir.

- [ ] **Backup hecho** antes de limpiar (ver `DB_BACKUP_RESTORE.md`)
- [ ] Simulación revisada (`limpiar-demo` sin `--confirmar`)
- [ ] O bien: `OCULTAR_DATOS_DEMO=1` si preferís ocultarlos sin borrarlos
- [ ] Verificado que `/estadisticas/posiciones` ya no trae equipos inventados

---

## 5. Validar endpoints críticos

```bash
API=https://<tu-backend>/api/v1
curl $API/health        # {"status":"ok"}
curl $API/health/db     # {"database":"ok","dialect":"postgresql",...}
curl $API/equipos
curl "$API/estadisticas/posiciones?categoria=CADETE_MASCULINO&grupo=A"
curl $API/arbitros
curl $API/agenda/actividades
curl $API/galeria
curl $API/estadisticas/resumen   # cifras de la portada
```

- [ ] Todos responden 200
- [ ] `/health/db` reporta `postgresql` **y `"migraciones": "al día"`**

> `/health/db` ahora falla con **503** si la base no tiene esquema o si le
> faltan migraciones, y dice qué revisión tiene y cuál espera. Antes devolvía
> 200 con solo poder conectarse, así que si las migraciones no corrían el
> servicio quedaba «Live» en Render mientras todos los endpoints devolvían 500.
> Es la primera verificación después de cada deploy.
- [ ] `/estadisticas/resumen` devuelve los contadores esperados (la portada
      depende de este endpoint)

---

## 6. Validar login admin + planillero

```bash
TOKEN=$(curl -s -X POST $API/auth/login -H "Content-Type: application/json" \
  -d '{"username":"<ADMIN_USERNAME>","password":"<ADMIN_PASSWORD>"}' \
  | python3 -c "import sys,json;print(json.load(sys.stdin)['access_token'])")

curl $API/protected/me -H "Authorization: Bearer $TOKEN"
# → {"identity":"...","role":"ADMIN"}
```

En producción los planilleros **no** se siembran: se crean desde el panel
(`/admin/planilleros`). La contraseña exige 8 caracteres como mínimo.

- [ ] Login ADMIN devuelve `role: ADMIN`
- [ ] Planilleros reales creados desde el panel (uno por persona, no compartidos)
- [ ] Login PLANILLERO devuelve `role: PLANILLERO`
- [ ] Un PLANILLERO recibe **403** al intentar crear un equipo
- [ ] Credenciales incorrectas devuelven 401
- [ ] Tras 10 intentos fallidos seguidos, el login responde **429** con
      `Retry-After` (freno de fuerza bruta; un login correcto lo limpia)
- [ ] Desactivar un planillero **con la sesión abierta** lo saca al login en su
      siguiente acción (la revocación es inmediata, no espera a que expire)

---

## 7. Validar creación y finalización de partido

Flujo completo desde la UI (`/staff/login`):

- [ ] Crear jugadores en dos equipos de la misma categoría y grupo
- [ ] Crear partido (categoría, grupo, fecha, hora, cancha, fase)
- [ ] **Asignar la mesa** (botón «Mesa»): un anotador y un cronometrista
- [ ] Un planillero **fuera** de esa mesa recibe 403 al registrar un evento
- [ ] En `/staff/planilla`, cada planillero ve solo los partidos de su mesa
- [ ] **Iniciar** → estado `EN_CURSO`
- [ ] Registrar gol, amonestación y exclusión 2 min desde la planilla
- [ ] Público **no** ve marcador ni eventos mientras está `EN_CURSO`
- [ ] **Finalizar 1er tiempo** → marcador de 1T queda congelado
- [ ] Registrar evento durante el descanso → rechazado (409)
- [ ] **Iniciar 2do tiempo** → se pueden registrar eventos otra vez
- [ ] Minuto fuera de la mitad en curso (p. ej. 58 en el 1er tiempo) → rechazado
- [ ] Asignar exactamente 2 árbitros
- [ ] Finalizar → el acta se firma sola con los dos nombres de la mesa
- [ ] Finalizar sin árbitros → rechazado (409)
- [ ] Con registros pendientes de enviar, el cierre queda bloqueado

### 7.1 Resistencia en cancha (probar desde el celular)

- [ ] Con el avión activado, registrar goles: quedan marcados «sin enviar» y
      aparece la franja amarilla con el contador
- [ ] Al recuperar la señal se envían solos en menos de 5 s
- [ ] Con dos celulares en la misma mesa, lo que anota uno aparece en el otro
      en menos de 5 s (pantalla encendida)
- [ ] Registrar el mismo gol dos veces por reintento **no** lo duplica
- [ ] La pantalla no se apaga sola mientras se planilla (wake lock)
- [ ] La app se puede «agregar a pantalla de inicio» con su ícono

---

## 8. Validar estadísticas y detalle finalizado

- [ ] `/partidos/<id>/detalle` visible al público tras `FINALIZADO`
- [ ] Marcador final correcto
- [ ] Marcador de primer tiempo correcto (congelado, no recalculado)
- [ ] Totales de disciplina (amonestaciones, 2', descalificaciones) correctos
- [ ] Timeline completo, con separador de medio tiempo
- [ ] Posiciones con regla **2/1/0** (victoria 2, empate 1, derrota 0)
- [ ] `PJ = PG + PE + PP` en cada fila
- [ ] Posiciones **separadas por grupo** (no mezcla grupos)
- [ ] Goleadores con categoría y grupo

---

## 9. Post-deploy

- [ ] `pg_dump` de producción tras el primer deploy exitoso
- [ ] Backup diario programado (`DB_BACKUP_RESTORE.md` §3)
- [ ] Prueba de restauración en staging agendada (§4)
- [ ] Revisar que el proyecto de Supabase no se pause por inactividad antes de
      las fechas del torneo

---

## Rollback

Si un deploy sale mal:

1. Revertir el servicio a la versión anterior desde el panel de Render.
2. Si la migración ya corrió y hay que deshacerla:
   ```bash
   flask --app run:app db downgrade <revision_anterior>
   ```
   `-1` **no funciona** como argumento (Click lo lee como opción). Usar el hash
   de la revisión, que se obtiene con `flask --app run:app db history`.
3. Si los datos quedaron inconsistentes, restaurar el último dump
   (`DB_BACKUP_RESTORE.md` §2).
