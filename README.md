# Medellín Handball Cup 🤾

Plataforma web full-stack para gestionar y publicar la información del torneo
universitario **Medellín Handball Cup**: resultados en vivo, fixture, equipos,
estadísticas y una planilla digital móvil para registrar eventos en cancha.

---

## 1. Descripción del sistema

Dos tipos de usuario:

- **Público general** (sin login): consulta inicio, fixture, equipos,
  estadísticas, agenda y transmisiones.
- **Organizador / Admin** (con login JWT): gestiona equipos, jugadores y
  partidos, y registra eventos en vivo desde la planilla móvil que actualiza el
  marcador y las estadísticas automáticamente.

Diseño **móvil-first**, limpio y elegante, pensado para usarse desde el celular
en la cancha.

---

## 2. Arquitectura

```
handball-cup/
├── backend/          API REST (Flask + PostgreSQL)
│   └── app/
│       ├── models/       persistencia (SQLAlchemy)
│       ├── schemas/      validación de payloads
│       ├── services/     lógica de negocio
│       ├── routes/       HTTP (blueprints /api/v1)
│       └── utils/        errores, respuestas, constantes
└── frontend/         SPA (React + Vite + TypeScript + Tailwind)
    └── src/
        ├── api/          cliente axios + módulos por recurso
        ├── components/   ui/ (reutilizables) y handball/ (dominio)
        ├── pages/        public/ y admin/
        ├── context/      AuthContext (JWT)
        ├── hooks/        useAuth, useAsync
        ├── layouts/      PublicLayout, AdminLayout
        └── router/       AppRouter, ProtectedRoute
```

**Separación de responsabilidades (backend):** `routes → services → models`; la
validación vive en `schemas/`. **Frontend:** capa `api/` tipada, componentes
reutilizables, estados de loading/empty/error en todas las vistas de datos.

Contrato de respuestas del backend: éxito `{ "success": true, "data": ... }`,
error `{ "success": false, "error": { "code", "message", "details" } }`.
(La ruta de login devuelve directamente `{ access_token, token_type }`.)

---

## 3. Stack

| Capa      | Tecnologías                                                      |
| --------- | --------------------------------------------------------------- |
| Backend   | Python, Flask, SQLAlchemy, Flask-Migrate, Flask-JWT-Extended    |
| Frontend  | React, Vite, TypeScript, Tailwind CSS, React Router, Axios      |
| Base datos| PostgreSQL (Supabase en producción; SQLite para pruebas locales)|
| Deploy    | Render (backend), Vercel (frontend), Supabase (DB)              |

---

## 4. Setup local

### 4.1 Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt

cp .env.development.example .env.development   # edita DATABASE_URL

# Base de datos PostgreSQL local
createdb handball_cup
flask --app run:app db upgrade    # aplica las migraciones
flask --app run:app seed-all      # equipos 2023 + árbitros (idempotente)
flask --app run:app run --debug --port 5001    # http://localhost:5001
```

> **PostgreSQL es obligatorio** en desarrollo, staging y producción: el mismo
> motor en todos los entornos evita que una migración pase en local y falle en
> el servidor. SQLite queda solo para la suite de tests.
>
> ⚠️ **Nunca pongas la base en `/tmp`.** macOS borra esa carpeta en cada
> arranque. Así se perdió la base de desarrollo el 2026-08-04.
>
> Detalles en [`docs/DEPLOY_CHECKLIST.md`](docs/DEPLOY_CHECKLIST.md) y
> [`docs/DB_BACKUP_RESTORE.md`](docs/DB_BACKUP_RESTORE.md).

### 4.2 Frontend

```bash
cd frontend
npm install
cp .env.example .env              # VITE_API_URL=http://localhost:5000/api/v1
npm run dev                       # http://localhost:5173
```

---

## 5. Variables de entorno

### Backend (`backend/.env`)

| Variable         | Descripción                                            |
| ---------------- | ------------------------------------------------------ |
| `FLASK_ENV`      | `development` o `production`                            |
| `SECRET_KEY`     | clave secreta de Flask                                  |
| `JWT_SECRET_KEY` | clave para firmar los JWT (usa 32+ caracteres)          |
| `DATABASE_URL`   | cadena PostgreSQL (`postgresql://…`)                    |
| `ADMIN_USERNAME` | usuario admin                                           |
| `ADMIN_PASSWORD` | contraseña admin                                        |
| `CORS_ORIGINS`   | dominio(s) del frontend permitido(s), coma-separados   |

### Frontend (`frontend/.env`)

| Variable           | Descripción                                            |
| ------------------ | ------------------------------------------------------ |
| `VITE_API_URL`     | URL base del backend, incluyendo `/api/v1`             |
| `VITE_YOUTUBE_URL` | (opcional) canal de YouTube para Transmisiones         |

---

## 6. Migraciones

```bash
cd backend
flask --app run:app db migrate -m "descripcion"   # generar (tras cambiar modelos)
flask --app run:app db upgrade                     # aplicar
```

La migración inicial ya está incluida en `backend/migrations/versions/`.

---

## 7. Deploy

### 7.1 Base de datos — Supabase

1. Crea un proyecto en Supabase.
2. Copia la connection string del **Session pooler** (botón «Connect») → será
   tu `DATABASE_URL`. La «Direct connection» es solo IPv6 y Render no la alcanza.

### 7.2 Backend — Render

1. Nuevo **Blueprint** con la ruta `backend/render.yaml` (no está en la raíz).
   Ya trae `rootDir: backend`, Python 3.12.13, el build, el start y el health
   check.
2. Las migraciones corren solas en el build (`... && flask --app run:app db
   upgrade`): el plan free no tiene pre-deploy ni Shell.
3. Configura las env vars marcadas `sync: false` (`DATABASE_URL` = Session
   pooler de Supabase, `CORS_ORIGINS` = URL de Vercel, `ADMIN_*`).
4. Las semillas se corren desde tu máquina contra Supabase: ver
   `docs/DEPLOY_CHECKLIST.md` §4.

### 7.3 Frontend — Vercel

1. Importa el repo, **Root Directory: `frontend`**.
2. Build: `npm run build` · Output: `dist` (Vite por defecto).
3. Env var: `VITE_API_URL=https://<tu-backend>.onrender.com/api/v1`.
4. `frontend/vercel.json` ya incluye el rewrite SPA (rutas como `/fixture` o
   `/admin/planilla` funcionan al recargar).

> Asegúrate de que `CORS_ORIGINS` en Render incluya el dominio de Vercel.

---

## 8. Credenciales demo

Se definen mediante `ADMIN_USERNAME` / `ADMIN_PASSWORD` en el backend. Ejemplo:

```
usuario: organizador
clave:   (la que configures en ADMIN_PASSWORD)
```

Acceso al panel: `/admin/login`.

---

## 9. Flujo de uso (demo del flujo principal)

1. **Login admin** → `/admin/login`.
2. **Crear equipos** → `/admin/equipos` (nombre + categoría).
3. **Crear jugadores** → `/admin/jugadores` (nombre, dorsal, equipo).
4. **Crear partido** → `/admin/partidos` (local, visitante, fecha, hora, cancha,
   categoría, fase).
5. **Iniciar partido** → botón *Iniciar* (pasa a `EN_CURSO`).
6. **Registrar eventos** → `/admin/planilla`: selecciona el partido en curso,
   elige minuto y jugador, y pulsa *Gol / 🟨 / 🟥*. El marcador se actualiza solo.
7. **Ver resultados públicos** → `/` (inicio), `/fixture`, `/estadisticas`
   reflejan el marcador, goleadores y tabla de posiciones en tiempo real.

---

## 10. Reglas de negocio clave

- Solo se registran eventos en partidos `EN_CURSO`.
- Un `GOL` actualiza el marcador (recalculado desde la tabla de eventos, sin
  desincronización); las tarjetas no.
- Transiciones de estado: `PROGRAMADO → EN_CURSO → FINALIZADO` (el resto se
  bloquea).
- Número de camiseta único por equipo.
- Escritura protegida con JWT; lectura pública de solo lectura.

---

## 11. Identidad visual

- Navy `#0f1923` · Crema `#f5f4f0` · Dorado `#c8a84b`
- Títulos **Bebas Neue** · Cuerpo **DM Sans**
- Navbar inferior con iconos en móvil para la navegación pública.

---

Documentación detallada del backend en [`backend/README.md`](backend/README.md).
