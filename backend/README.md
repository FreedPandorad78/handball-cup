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

**Filtros de consulta (query params):**

- `GET /equipos?categoria=CADETE_MASCULINO`
- `GET /jugadores?equipo_id=1&categoria=CADETE_MASCULINO`
- `GET /partidos?categoria=CADETE_MASCULINO&estado=EN_CURSO&fecha=2026-08-10`

Categorías válidas: `CADETE_MASCULINO`, `CADETE_FEMENINO`, `INFANTIL_MASCULINO`.
Estados válidos: `PROGRAMADO`, `EN_CURSO`, `FINALIZADO`.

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
│   │   └── partido_schema.py
│   ├── services/              # lógica de negocio
│   │   ├── equipo_service.py
│   │   ├── jugador_service.py
│   │   └── partido_service.py
│   ├── routes/                # HTTP (request/response)
│   │   ├── auth.py
│   │   ├── health.py
│   │   ├── protected.py
│   │   ├── equipos.py
│   │   ├── jugadores.py
│   │   └── partidos.py
│   └── utils/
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
