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

Copia `.env.example` a `.env` y completa los valores:

```bash
cp .env.example .env
```

```env
FLASK_ENV=development
SECRET_KEY=tu-clave-secreta
JWT_SECRET_KEY=tu-jwt-secret
DATABASE_URL=postgresql://usuario:password@localhost:5432/handball_cup
ADMIN_USERNAME=organizador
ADMIN_PASSWORD=tu-password-admin
```

Crea la base de datos en PostgreSQL:

```sql
CREATE DATABASE handball_cup;
```

---

## Ejecución local

```bash
# Con entorno virtual activo
flask --app run:app run --debug
```

El servidor inicia en `http://localhost:5000`.

---

## Migraciones

```bash
# Solo la primera vez (ya está hecho si el repo incluye /migrations)
flask --app run:app db init

# Generar migración desde los modelos
flask --app run:app db migrate -m "init schema"

# Aplicar migraciones a la base de datos
flask --app run:app db upgrade
```

---

## Semillas (seed)

```bash
# Crea los 8 árbitros oficiales del torneo (idempotente)
flask --app run:app seed-arbitros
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

**Filtros de consulta (query params):**

- `GET /equipos?categoria=CADETE_MASCULINO`
- `GET /jugadores?equipo_id=1&categoria=CADETE_MASCULINO`
- `GET /partidos?categoria=CADETE_MASCULINO&estado=EN_CURSO&fecha=2026-08-10`
- `GET /eventos?partido_id=1`
- `GET /estadisticas/goleadores?categoria=CADETE_MASCULINO&limit=10`
- `GET /estadisticas/posiciones?categoria=CADETE_MASCULINO`

Categorías válidas: `CADETE_MASCULINO`, `CADETE_FEMENINO`, `INFANTIL_MASCULINO`.
Estados válidos: `PROGRAMADO`, `EN_CURSO`, `FINALIZADO`.
Tipos de evento: `GOL`, `TARJETA_AMARILLA`, `TARJETA_ROJA`.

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

1. Crear un servicio Web en Render apuntando al repositorio.
2. Build command: `pip install -r requirements.txt`
3. Start command: `gunicorn run:app`
4. Agregar `gunicorn` a `requirements.txt`.
5. Configurar las variables de entorno en el panel de Render.
6. Ejecutar migraciones vía Render Shell: `flask --app run:app db upgrade`.
