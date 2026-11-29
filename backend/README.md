# Medellín Handball Cup — Backend

API REST construida con Flask + PostgreSQL para la plataforma del torneo universitario.

---

## Requisitos previos

- Python 3.9+
- PostgreSQL corriendo localmente (o Supabase en producción)
- `pip` o `pip3`

---

## Instalación

```bash
cd backend

# Crear entorno virtual
python3 -m venv venv
source venv/bin/activate       # macOS/Linux
# venv\Scripts\activate        # Windows

# Instalar dependencias
pip install -r requirements.txt
```
---

## Configuración

La configuración se resuelve por entorno. `FLASK_ENV` decide qué archivo se
carga: `.env.development`, `.env.staging` o `.env.production`. Después se carga
`.env` como base compartida (opcional). Las variables reales del sistema
—las del panel de Render— **siempre ganan** sobre los archivos.

```bash
cp .env.development.example .env.development   # y completá los valores
```

### Variables obligatorias

| Variable | development | staging / production |
| -------- | ----------- | -------------------- |
| `DATABASE_URL` | **sí** | **sí** |
| `SECRET_KEY` | opcional (default dev) | **sí** |
| `JWT_SECRET_KEY` | opcional (default dev) | **sí** |
| `ADMIN_USERNAME` | opcional | **sí** |
| `ADMIN_PASSWORD` | opcional | **sí** |
| `CORS_ORIGINS` | opcional (`*`) | **sí** (dominio real) |
| `JWT_EXPIRES_SECONDS` | opcional (12 h) | opcional (12 h) |
| `LOGIN_MAX_INTENTOS` | opcional (10) | opcional (10) |
| `LOGIN_VENTANA_SEGUNDOS` | opcional (300) | opcional (300) |
| `OCULTAR_DATOS_DEMO` | opcional (apagado) | opcional (apagado) |

`JWT_EXPIRES_SECONDS` define cuánto dura la sesión del staff. El default son
12 horas, una jornada completa de torneo: con una hora al planillero lo
expulsaba a mitad de partido, justo cuando no puede ponerse a re-loguearse.

Si falta alguna obligatoria, la app **no arranca** y muestra qué falta y dónde
definirla. No hay cadena de conexión por defecto: un fallback silencioso es lo
que hace que la app corra contra la base equivocada sin que nadie se entere.

`DATABASE_URL` acepta el prefijo `postgres://` (el que entrega Render) y lo
normaliza a `postgresql://`.

Crea la base de datos en PostgreSQL:

```sql
CREATE DATABASE handball_cup;
```

---

## Ejecución local

```bash
# Con entorno virtual activo
flask --app run:app run --debug --port 5001

# Equivalente: run.py toma el puerto de la variable PORT (ya viene en
# .env.development), así no hay que acordarse del --port.
python run.py
```

El servidor inicia en `http://localhost:5001`.

> Puerto 5001 y no 5000: AirPlay Receiver de macOS ocupa el 5000 (incluido
> IPv6), y el navegador resuelve `localhost` a `::1` → responde AirPlay con 403.

Healthchecks:

- `GET /api/v1/health` — liveness, no toca la base. Es el que debe apuntar el
  health check de Render.
- `GET /api/v1/health/db` — readiness, ejecuta `SELECT 1` y reporta el dialecto.
  Devuelve 503 si la conexión falla.

---

## Migraciones

```bash
flask --app run:app db upgrade                    # aplicar
flask --app run:app db migrate -m "descripcion"   # generar tras cambiar modelos
flask --app run:app db current                    # revisión actual
flask --app run:app db history                    # listado de revisiones
```

Rollback:

```bash
flask --app run:app db downgrade <hash_revision>
```

> `-1` **no funciona** como argumento: Click lo interpreta como una opción y
> falla con `No such option: -1`. Usá el hash que devuelve `db history`.

En PostgreSQL el modo *batch* de Alembic se desactiva solo (solo hace falta en
SQLite, que no soporta `ALTER TABLE` completo).

---

## Semillas (seed)

Todas son idempotentes: correrlas dos veces no duplica nada.

```bash
flask --app run:app seed-all         # equipos 2023 + árbitros + planillero
flask --app run:app seed-2023        # solo equipos de la edición 2023
flask --app run:app seed-arbitros    # solo los 8 árbitros oficiales
flask --app run:app crear-planillero <usuario> <clave> [--nombre "Nombre"]
```

`seed-all` crea el planillero solo si `SEED_PLANILLERO_USERNAME` y
`SEED_PLANILLERO_PASSWORD` están definidas (no se hardcodea ninguna credencial).
**No las definas en producción**: ahí los planilleros se crean desde el panel.

Qué **no** se siembra, porque no son tablas:

- **Categorías** — viven en `CategoriaEnum` (código). Son 4: Cadete Masculino,
  Cadete Femenino, Infantil Masculino, Infantil Femenino.
- **Grupos** — son una columna de `Equipo`/`Partido` con `server_default 'A'`.
- **Usuario admin** — sale de `ADMIN_USERNAME`/`ADMIN_PASSWORD`, no de la base.

`seed-all` los reporta al final para que puedas verificarlos de un vistazo.

---

## Tests

```bash
python -m pytest tests/ -q                      # SQLite (rápido)

# Contra PostgreSQL — obligatorio antes de desplegar
TEST_DATABASE_URL="postgresql://postgres:PASS@localhost:5432/handball_cup_test" \
  python -m pytest tests/ -q
```

---

## Formato de respuestas

Todas las respuestas siguen un formato consistente.

Éxito:

```json
{ "success": true, "data": { ... } }
```

Error:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Datos inválidos",
    "details": { "campo": "motivo" }
  }
}
```

Códigos de error usados: `400` (payload inválido), `401` (sin token / token inválido),
`404` (no encontrado), `409` (conflicto lógico, ej. camiseta duplicada),
`422` (error de validación).

---

## Endpoints

| Método | Ruta                          | Acceso        |
| ------ | ----------------------------- | ------------- |
| GET    | `/api/v1/health`              | público       |
| POST   | `/api/v1/auth/login`          | público       |
| GET    | `/api/v1/protected/me`        | JWT           |
| GET    | `/api/v1/equipos`             | público       |
| GET    | `/api/v1/equipos/<id>`        | público       |
| POST   | `/api/v1/equipos`             | JWT           |
| PUT    | `/api/v1/equipos/<id>`        | JWT           |
| DELETE | `/api/v1/equipos/<id>`        | JWT           |
| GET    | `/api/v1/jugadores`           | público       |
| GET    | `/api/v1/jugadores/<id>`      | público       |
| POST   | `/api/v1/jugadores`           | JWT           |
| PUT    | `/api/v1/jugadores/<id>`      | JWT           |
| DELETE | `/api/v1/jugadores/<id>`      | JWT           |
| GET    | `/api/v1/partidos`            | público       |
| GET    | `/api/v1/partidos/<id>`       | público       |
| POST   | `/api/v1/partidos`            | JWT           |
| PUT    | `/api/v1/partidos/<id>`       | JWT           |
| DELETE | `/api/v1/partidos/<id>`       | JWT           |
| GET    | `/api/v1/eventos?partido_id=<id>`         | público |
| POST   | `/api/v1/eventos`             | JWT           |
| DELETE | `/api/v1/eventos/<id>`        | JWT           |
| GET    | `/api/v1/estadisticas/goleadores`         | público |
| GET    | `/api/v1/estadisticas/posiciones`         | público |
| GET    | `/api/v1/estadisticas/resumen`            | público |
| POST   | `/api/v1/partidos/<id>/planilleros`       | JWT ADMIN |

**Filtros de consulta (query params):**

- `GET /equipos?categoria=CADETE_MASCULINO`
- `GET /jugadores?equipo_id=1&categoria=CADETE_MASCULINO`
- `GET /partidos?categoria=CADETE_MASCULINO&estado=EN_CURSO&fecha=2026-08-10`
- `GET /partidos?mios=1` — solo los partidos de la mesa del planillero autenticado
- `GET /eventos?partido_id=1`
- `GET /estadisticas/goleadores?categoria=CADETE_MASCULINO&limit=10`
- `GET /estadisticas/posiciones?categoria=CADETE_MASCULINO`

Categorías válidas: `CADETE_MASCULINO`, `CADETE_FEMENINO`, `INFANTIL_MASCULINO`.
Estados válidos: `PROGRAMADO`, `EN_CURSO`, `FINALIZADO`.
Tipos de evento: `GOL`, `TARJETA_AMARILLA`, `TARJETA_ROJA`.

---

## Datos reales vs. datos de la demo

Equipos, jugadores y partidos llevan la columna `origen`: `NULL` = dato real,
`"seed_demo"` = generado por las semillas para poder mostrar la plataforma
antes de cerrar la inscripción.

La columna existía desde el principio pero **nada filtraba por ella**, así que
el sitio público mezclaba las dos cosas: posiciones y goleadores salían
dominados por resultados inventados. Ahora hay dos herramientas:

```bash
# 1) Interruptor: deja de servir los datos demo sin borrarlos.
#    APAGADO por defecto — encenderlo hoy dejaría el sitio casi vacío.
OCULTAR_DATOS_DEMO=1

# 2) Limpieza definitiva, cuando ya estén cargados los equipos reales.
flask --app run:app limpiar-demo              # simula: solo muestra qué borraría
flask --app run:app limpiar-demo --confirmar  # borra de verdad
```

`limpiar-demo` se niega a correr si algún partido **real** usa equipos de la
demo (rompería la clave foránea) y te dice cuáles son, para corregirlos primero.
Hacé un respaldo antes: ver `docs/DB_BACKUP_RESTORE.md`.

## Protección del login

`POST /auth/login` lleva un freno de fuerza bruta en memoria del proceso
(`app/utils/rate_limit.py`): tras `LOGIN_MAX_INTENTOS` fallos en
`LOGIN_VENTANA_SEGUNDOS` para el par (IP, usuario), responde `429` con
`Retry-After`. Solo cuentan los intentos **fallidos** y un login correcto limpia
el contador, así que equivocarse tecleando en la cancha no deja a nadie afuera.

> Es un contador por proceso: se reinicia con el servicio y, con varios workers
> de gunicorn, cada uno lleva su propia cuenta. Alcanza para el despliegue
> actual (un worker); si el servicio escala, hay que moverlo a un almacén
> compartido.

Las contraseñas de planillero exigen al menos
`MIN_PASSWORD_PLANILLERO` (8) caracteres, solo al crearlas o cambiarlas: las que
ya existen siguen funcionando.

## Roles y cuentas

| Rol | De dónde sale | Puede |
| --- | --- | --- |
| `ADMIN` | variables `ADMIN_USERNAME` / `ADMIN_PASSWORD` | todo |
| `ORGANIZADOR` | tabla `usuarios` (la crea el ADMIN en `/admin/cuentas`) | todo lo del ADMIN **menos** manejar cuentas (`/usuarios`, crear/editar/borrar planilleros) y reabrir actas |
| `PLANILLERO` | tabla `planilleros` | la planilla de los partidos de su mesa |
| `DELEGADO` | tabla `usuarios` | (entrenador) por ahora solo entra; inscribirá sus equipos |
| `ESTADISTICAS` | tabla `usuarios` | por ahora solo entra; descargará actas y estadísticas |

Los grupos viven en `app/utils/auth.py`: `ROLES_GESTION` (ADMIN, ORGANIZADOR)
y `ROLES_PLANILLA` (ADMIN, ORGANIZADOR, PLANILLERO). Para ver lo que el público
no ve (marcador en vivo, actividades ocultas) se usa `es_gestion()`.

El login prueba en orden admin → planillero → cuenta, así que el usuario es
**único entre las tres fuentes** (`usuario_service.validar_username_libre`).
Las cuentas de `usuarios` se guardan y se comparan en minúscula.

## Reportes (rol Estadísticas)

La persona de estadísticas (rol `ESTADISTICAS`) entra a `/reportes` en el
frontend: baja el Excel del torneo y las actas en PDF. La gestión ve lo mismo
en el menú «Reportes» del panel.

| Ruta | Quién | Para qué |
| --- | --- | --- |
| `GET /reportes/torneo.xlsx?categoria=` | gestión, estadísticas | Excel: Resumen, Posiciones, Goleadores, Resultados, Jugadores, Jugadas |
| `GET /partidos/:id/acta` | + estadísticas (solo lectura) | el acta, solo de partidos FINALIZADOS |

El Excel usa las mismas reglas que el sitio: solo partidos finalizados y
eventos vigentes, sin datos demo si están ocultos, y nada de la inscripción
privada. Los textos se escriben siempre como texto (un nombre que empiece por
«=» no se vuelve fórmula). El PDF del acta lo genera el navegador
(«Imprimir / Guardar PDF»), también varias actas de un día en un solo PDF.

## Inscripción de equipos (entrenadores)

Los entrenadores crean su propia cuenta (rol `DELEGADO`) con el **código del
torneo** y arman la inscripción de sus equipos. Nada pasa al torneo hasta que
un organizador la aprueba.

| Ruta | Quién | Para qué |
| --- | --- | --- |
| `GET /inscripcion/estado` | público | `{abiertas}`: mostrar o no el botón. Nunca el código |
| `POST /inscripcion/registro` | público | crea la cuenta del entrenador y devuelve su token (entra directo) |
| `GET/PUT /inscripcion/config` | gestión | abrir/cerrar y cambiar el código |
| `GET /inscripciones` | entrenador (las suyas), gestión (todas) | lista con progreso y `faltantes` |
| `POST /inscripciones` | entrenador, gestión (con `delegado_id`) | abre una inscripción en BORRADOR |
| `GET /inscripcion/entrenadores` | gestión | cuentas de entrenador, para inscribir a nombre de uno |
| `GET/PUT/DELETE /inscripciones/:id` | dueño o gestión | ver, renombrar, borrar (solo BORRADOR) |
| `POST /inscripciones/:id/personas` · `PUT/DELETE …/personas/:pid` | dueño o gestión | jugadores, entrenador y asistentes |
| `PUT/GET …/personas/:pid/fotos/cara\|documento` | dueño o gestión | subir (multipart `foto`) o ver una foto |
| `POST /inscripciones/:id/enviar` | dueño o gestión | `{acepta_politica: true}` → ENVIADA |
| `POST /inscripciones/:id/observar` | gestión | `{observacion, personas: [{id, observacion}]}` → OBSERVADA |
| `POST /inscripciones/:id/aprobar` | gestión | `{grupo?}` → APROBADA: crea el `Equipo` y sus `Jugador` |

Reglas: máximo 16 jugadores, 2 asistentes y 1 entrenador; mínimo 7 jugadores
para enviar (`MIN_JUGADORES_INSCRIPCION`, por confirmar con la organización);
camiseta y documento únicos dentro del equipo; nombre de equipo único por
categoría (sin importar tildes ni mayúsculas). El entrenador solo edita en
BORRADOR u OBSERVADA; una OBSERVADA se puede reenviar aunque ya hayan cerrado.
La gestión además corrige una ENVIADA durante la revisión, e inscribe o envía
a nombre de un entrenador aunque estén cerradas. APROBADA no se edita.

**Revisión.** Aprobar pasa al torneo solo el nombre del equipo y el nombre y la
camiseta de cada jugador; documentos, fechas y fotos se quedan en la
inscripción. Si ya hay un equipo real con ese nombre en la categoría (p. ej.
cargado por Excel), no aprueba (409). Para la gestión, `GET /inscripciones` y
`GET /inscripciones/:id` traen `alertas`: documentos que también aparecen en
otra inscripción. Avisan, no bloquean.

**Privacidad.** Las tablas `inscripciones` e `inscripcion_personas` (documento,
fecha de nacimiento, claves de fotos) no se exponen en ninguna ruta pública.
Una inscripción ajena responde 404, no 403. Las fotos viven en un bucket
**privado** y el backend las entrega con `Cache-Control: private, no-store`
después de revisar permisos; cada vista de un documento queda en el log.
Antes de guardarse, cada foto se reabre y se vuelve a guardar como JPEG nuevo
(`services/imagenes.py`): se achica, se endereza y pierde todos los metadatos,
incluida la ubicación GPS.

**Almacenamiento** (`services/almacen.py`): carpeta local en desarrollo y tests,
Supabase Storage en staging/producción (`SUPABASE_URL`, `SUPABASE_SERVICE_KEY`,
`SUPABASE_BUCKET`). Si faltan, la app arranca igual y solo las fotos dan 503.
`pg_dump` **no** respalda estos archivos: hay que respaldar el bucket aparte.

### Revocar la sesión de un planillero o de una cuenta

`activo` se revisa en **cada petición**, no solo al hacer login
(`register_jwt_handlers` en `app/utils/errors.py`). Desactivar o borrar a un
planillero desde el panel le corta el acceso al instante: su token deja de
servir aunque todavía no haya expirado, y el frontend lo manda al login.

Importa porque la sesión dura 12 horas: sin esto, un celular perdido a media
mañana seguía pudiendo modificar actas hasta la noche. Cuesta una lectura por
clave primaria en cada petición autenticada de un planillero; los ADMIN no la
pagan, porque su usuario vive en variables de entorno y no en la base.

Con las cuentas de `usuarios` pasa lo mismo y además se compara el **rol**: si
el ADMIN cambia a un organizador a delegado, el token viejo deja de servir y
tiene que volver a entrar con su rol nuevo.

### Concurrencia: un worker con hilos

```
gunicorn run:app --bind 0.0.0.0:$PORT --workers 1 --threads 8 --timeout 60
```

**Un worker con hilos, no varios workers.** Sin `--threads`, gunicorn usa un
worker síncrono que atiende una petición a la vez: con el auto-refresco del
sitio público (cada visitante pide de nuevo cada 30 s) eso se satura rápido.

Y no se suben los *workers* porque el freno de fuerza bruta cuenta en memoria
del proceso: con N workers el límite real se multiplica por N. Un solo proceso
mantiene el contador único, y los hilos dan la concurrencia. `DB_POOL_SIZE`
debe cubrir a los hilos (10 en `render.yaml`).

## Mesa de control: los 2 planilleros de un partido

Un partido de balonmano se lleva entre dos personas en la mesa, con tareas
distintas: el **anotador** (goles y sanciones) y el **cronometrista** (reloj,
tiempos muertos y exclusiones). El ADMIN los asigna con:

```bash
curl -X POST http://localhost:5001/api/v1/partidos/1/planilleros \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"planilleros": [
        {"planillero_id": 3, "rol": "ANOTADOR"},
        {"planillero_id": 5, "rol": "CRONOMETRISTA"}]}'
```

Consecuencias de tener mesa asignada:

- **Acceso restringido.** Solo esos dos planilleros (y cualquier ADMIN) pueden
  tocar el acta: registrar eventos, pedir tiempos muertos, manejar el reloj,
  asignar árbitros y finalizar. El resto recibe `403`.
- **Firma automática.** `POST /partidos/<id>/finalizar` ya no necesita
  `planillero_nombre`: el acta se firma con los dos nombres de la mesa.
- **Un partido sin mesa queda abierto** a cualquier planillero y sigue pidiendo
  `planillero_nombre` al cerrar. Es deliberado, para no dejar sin planillar los
  partidos creados antes de esta función.

## Idempotencia: registrar desde la cancha sin perder eventos

`POST /eventos` y `POST /tiempos-muertos` aceptan un `client_event_id` opcional
(texto de hasta 64 caracteres, único por partido). Si llega dos veces la misma
clave —el celular reintentó porque se cayó la señal, o el planillero tocó dos
veces— el backend devuelve el registro que ya había guardado en vez de duplicar
el gol. La respuesta de `/eventos` trae `duplicado: true` en ese caso.

La planilla web usa esto para su cola de envíos: lo que no se puede enviar
queda en `localStorage` y se reintenta solo hasta confirmarse.

---

## Reglas de negocio en vivo

- **Eventos solo en partidos `EN_CURSO`.** Registrar (o eliminar) eventos en un
  partido `PROGRAMADO` o `FINALIZADO` devuelve `409`.
- **Marcador automático.** Un evento `GOL` recalcula `goles_local` /
  `goles_visitante` del partido; las tarjetas no afectan el marcador. El marcador
  se recalcula contando los goles registrados (la tabla `eventos` es la fuente de
  verdad), por lo que eliminar un gol corrige el marcador sin desincronización.
- **Validaciones de evento.** El equipo debe participar en el partido (local o
  visitante); si se envía `jugador_id`, debe pertenecer a ese equipo; `jugador_id`
  es obligatorio para `GOL` y opcional para tarjetas.
- **Transiciones de estado permitidas:** `PROGRAMADO → EN_CURSO → FINALIZADO`.
  Se bloquean `PROGRAMADO → FINALIZADO` y cualquier salida de `FINALIZADO` (`409`).
- **Estadísticas calculadas en consulta** (no se persisten): goleadores cuenta
  eventos `GOL`; la tabla de posiciones considera solo partidos `FINALIZADO`
  (PTS 3/1/0, orden por PTS, luego DG, luego GF).

---

## Pruebas con curl

### Health check

```bash
curl http://localhost:5000/api/v1/health
# {"status": "ok"}
```

### Login (obtener JWT)

```bash
curl -X POST http://localhost:5000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username": "organizador", "password": "tu-password-admin"}'
# {"access_token": "eyJ...", "token_type": "bearer"}
```

Guarda el token en una variable para reutilizarlo:

```bash
TOKEN=$(curl -s -X POST http://localhost:5000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"organizador","password":"tu-password-admin"}' \
  | python3 -c "import sys,json;print(json.load(sys.stdin)['access_token'])")
```

### Endpoint protegido

```bash
curl http://localhost:5000/api/v1/protected/me \
  -H "Authorization: Bearer $TOKEN"
# {"identity": "organizador", "role": "admin"}
```

### Equipos

```bash
# Crear (JWT)
curl -X POST http://localhost:5000/api/v1/equipos \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"nombre":"Tigres","categoria":"CADETE_MASCULINO","logo_url":"https://ejemplo.com/logo.png"}'

# Listar (público) + filtro
curl http://localhost:5000/api/v1/equipos
curl "http://localhost:5000/api/v1/equipos?categoria=CADETE_MASCULINO"

# Detalle (público)
curl http://localhost:5000/api/v1/equipos/1

# Actualizar (JWT)
curl -X PUT http://localhost:5000/api/v1/equipos/1 \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"nombre":"Tigres FC"}'

# Eliminar (JWT) — falla con 409 si tiene jugadores o partidos asociados
curl -X DELETE http://localhost:5000/api/v1/equipos/1 \
  -H "Authorization: Bearer $TOKEN"
```

### Jugadores

```bash
# Crear (JWT) — 409 si el número de camiseta ya existe en ese equipo
curl -X POST http://localhost:5000/api/v1/jugadores \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"nombre":"Juan Pérez","numero_camiseta":7,"equipo_id":1}'

# Listar con filtros (público)
curl "http://localhost:5000/api/v1/jugadores?equipo_id=1"
curl "http://localhost:5000/api/v1/jugadores?categoria=CADETE_MASCULINO"

# Actualizar / Eliminar (JWT)
curl -X PUT http://localhost:5000/api/v1/jugadores/1 \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"numero_camiseta":10}'
curl -X DELETE http://localhost:5000/api/v1/jugadores/1 \
  -H "Authorization: Bearer $TOKEN"
```

### Partidos

```bash
# Crear (JWT)
curl -X POST http://localhost:5000/api/v1/partidos \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"equipo_local_id":1,"equipo_visitante_id":2,"fecha":"2026-08-10","hora":"14:30","cancha":"Cancha 1","categoria":"CADETE_MASCULINO","fase":"GRUPOS"}'

# Listar con filtros (público)
curl "http://localhost:5000/api/v1/partidos?estado=PROGRAMADO&fecha=2026-08-10"

# Actualizar estado y marcador (JWT)
curl -X PUT http://localhost:5000/api/v1/partidos/1 \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"estado":"EN_CURSO","goles_local":1}'

# Eliminar (JWT)
curl -X DELETE http://localhost:5000/api/v1/partidos/1 \
  -H "Authorization: Bearer $TOKEN"
```

### Flujo completo de partido en vivo

```bash
# 1) Login (guarda el token)
TOKEN=$(curl -s -X POST http://localhost:5000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"organizador","password":"tu-password-admin"}' \
  | python3 -c "import sys,json;print(json.load(sys.stdin)['access_token'])")

# 2) Pasar el partido a EN_CURSO (requisito para registrar eventos)
curl -X PUT http://localhost:5000/api/v1/partidos/1 \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"estado":"EN_CURSO"}'

# 3) Registrar un GOL (actualiza el marcador automáticamente)
curl -X POST http://localhost:5000/api/v1/eventos \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"partido_id":1,"equipo_id":1,"jugador_id":1,"tipo":"GOL","minuto":10}'

# 3b) Registrar una tarjeta (no afecta el marcador)
curl -X POST http://localhost:5000/api/v1/eventos \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"partido_id":1,"equipo_id":2,"jugador_id":3,"tipo":"TARJETA_AMARILLA","minuto":15}'

# 4) Consultar eventos del partido (público)
curl "http://localhost:5000/api/v1/eventos?partido_id=1"

# 5) Eliminar un evento (recalcula el marcador)
curl -X DELETE http://localhost:5000/api/v1/eventos/1 \
  -H "Authorization: Bearer $TOKEN"

# 6) Finalizar el partido
curl -X PUT http://localhost:5000/api/v1/partidos/1 \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"estado":"FINALIZADO"}'

# 7) Consultar goleadores (público)
curl "http://localhost:5000/api/v1/estadisticas/goleadores?categoria=CADETE_MASCULINO&limit=10"

# 8) Consultar tabla de posiciones (público)
curl "http://localhost:5000/api/v1/estadisticas/posiciones?categoria=CADETE_MASCULINO"
```

---

## Estructura del proyecto

```
backend/
├── app/
│   ├── __init__.py            # create_app(), registro de blueprints y handlers
│   ├── config.py              # DevelopmentConfig / ProductionConfig
│   ├── extensions.py          # db, migrate, jwt
│   ├── models/                # persistencia (SQLAlchemy)
│   │   ├── equipo.py
│   │   ├── jugador.py
│   │   ├── partido.py
│   │   └── evento.py
│   ├── schemas/               # validación de payloads
│   │   ├── equipo_schema.py
│   │   ├── jugador_schema.py
│   │   ├── partido_schema.py
│   │   ├── evento_schema.py
│   │   └── estadisticas_schema.py
│   ├── services/              # lógica de negocio
│   │   ├── equipo_service.py
│   │   ├── jugador_service.py
│   │   ├── partido_service.py
│   │   ├── evento_service.py
│   │   └── estadisticas_service.py
│   ├── routes/                # HTTP (request/response)
│   │   ├── auth.py
│   │   ├── health.py
│   │   ├── protected.py
│   │   ├── equipos.py
│   │   ├── jugadores.py
│   │   ├── partidos.py
│   │   ├── eventos.py
│   │   └── estadisticas.py
│   └── utils/
│       ├── constants.py       # categorías, estados, tipos, puntos, transiciones
│       ├── errors.py          # APIError + handlers JSON consistentes
│       └── responses.py       # helper success()
├── migrations/                # migraciones Alembic
├── .env.example
├── requirements.txt
└── run.py
```

**Separación de responsabilidades:** `routes/` solo maneja request/response y
delega en `services/` (lógica de negocio), que a su vez usa `models/`
(persistencia). La validación de entrada vive en `schemas/`.

---

## Deploy (Render)

Usar el Blueprint `backend/render.yaml` (indicar esa ruta al crearlo en
Render). Ya define `rootDir: backend`, `PYTHON_VERSION=3.12.13`, el build (que
también aplica las migraciones, porque el plan free no tiene pre-deploy ni
Shell), el start con gunicorn y el health check. Solo falta cargar las
variables `sync: false` en el panel. Paso a paso completo en
`docs/DEPLOY_CHECKLIST.md`.
