# Medellín Handball Cup — Plataforma de gestión de torneos

Plataforma web full-stack para organizar y transmitir en tiempo real un torneo
internacional juvenil de balonmano: inscripción de equipos con verificación de
documentos, generación del fixture, planilla digital de partido desde el
celular, resultados en vivo, estadísticas, fase final y reportes.

Se usó en producción en la **Medellín Handball Cup 2026** (Colegio Corazonista,
Medellín, Colombia, del 16 al 19 de diciembre de 2026).

**Sitio oficial:** [medhandballcup.corazonistamedellin.com.co](https://medhandballcup.corazonistamedellin.com.co)

<p align="center">
  <img src="docs/capturas/inicio.png" alt="Portada del sitio" width="22%">
  <img src="docs/capturas/fase-final.png" alt="Fase final con la llave de semifinales y final" width="22%">
  <img src="docs/capturas/fixture.png" alt="Fixture con filtros y resultados" width="22%">
  <img src="docs/capturas/posiciones.png" alt="Tabla de posiciones" width="22%">
</p>
<p align="center"><sub>Portada · Fase final · Fixture · Posiciones (vista de celular)</sub></p>

---

## Resultados en producción (edición 2026)

| Indicador | Valor |
| --- | --- |
| Deportistas inscritos | 285 personas, con 298 participaciones (incluye deportistas en dos categorías) |
| Equipos | 23, en 4 categorías (Infantil y Cadete, femenino y masculino) |
| Delegaciones | Clubes de Colombia y Brasil |
| Partidos gestionados | 72, con planilla digital en tiempo real |
| Visitantes del sitio | 1125 durante el torneo |

---

## Funcionalidades

### Público (sin cuenta)
- Resultados **en vivo** con actualización automática, fixture con la sección
  "Próximos partidos" y detalle de cada partido.
- Tablas de posiciones con desempates según el reglamento: puntos, diferencia y
  goles en los enfrentamientos directos, y luego en los resultados generales.
- Goleadores, estadísticas por categoría, equipos, agenda, galería y
  transmisiones.
- Fase final (semifinales, final y puestos) con tarjetas destacadas.
- Instalable como app en el celular (PWA), con página sin conexión.

### Entrenadores y delegados
- **Inscripción de equipos** con jugadores, cuerpo técnico, foto de cara y foto
  del documento.
- **Detección de rostro en el propio celular** (MediaPipe): la foto se revisa
  sin salir del dispositivo.
- Seguimiento del estado de la inscripción y de sus equipos.

### Organización (panel con roles)
- Revisión y aprobación de inscripciones, e importación desde Excel.
- **Generador de fixture** configurable por días, canchas y horarios.
- **Planilla digital** de partido: goles, tarjetas, exclusiones de 2 minutos,
  tiempos muertos y prórroga en la fase final. El marcador se recalcula a
  partir de los eventos registrados, así nunca queda desincronizado.
- Asignación de mesas (planilleros) y árbitros por partido.
- Actas imprimibles, planilla física de respaldo, reportes y verificación de
  datos.
- Cuentas por rol: administrador, organizador, delegado, estadísticas y
  planillero.
- Datos del torneo (contacto, redes, responsable de los datos) editables desde
  el panel, sin redesplegar.

---

## Arquitectura

```
Navegador / celular (PWA)
        │  HTTPS
        ▼
Frontend · React + TypeScript (Vercel)
        │  API REST /api/v1 · JWT
        ▼
Backend · Flask (Render)
   routes → schemas (validación) → services (negocio) → models (SQLAlchemy)
        │
        ▼
PostgreSQL + almacenamiento de archivos (Supabase)
```

```
handball-cup/
├── backend/            API REST (Flask)
│   ├── app/
│   │   ├── models/       modelos SQLAlchemy
│   │   ├── schemas/      validación de payloads
│   │   ├── services/     lógica de negocio (fixture, estadísticas, inscripciones…)
│   │   ├── routes/       blueprints HTTP bajo /api/v1
│   │   └── utils/        errores, respuestas y constantes
│   ├── migrations/     migraciones Alembic
│   └── tests/          suite pytest
├── frontend/           SPA (React + Vite + TypeScript + Tailwind)
│   └── src/
│       ├── api/          cliente HTTP tipado por recurso
│       ├── components/   UI reutilizable y componentes del dominio
│       ├── pages/        public/, entrenador/, admin/, reportes/
│       ├── context/      sesión (JWT) y roles
│       ├── hooks/        datos, autorrefresco
│       └── lib/          reglas del dominio (categorías, fases, desempates)
└── docs/               despliegue, respaldos y restauración
```

**Contrato de la API:**
- Éxito: `{ "success": true, "data": ... }`.
- Error: `{ "success": false, "error": { "code", "message", "details" } }`.

---

## Stack

| Capa | Tecnologías |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, React Router, Axios, MediaPipe |
| Backend | Python 3.12, Flask, SQLAlchemy, Alembic (Flask-Migrate), Flask-JWT-Extended, Pillow, openpyxl |
| Base de datos | PostgreSQL (Supabase) |
| Pruebas | pytest, Vitest, Testing Library |
| Infraestructura | Vercel (frontend), Render (backend), Supabase (base de datos y archivos) |

---

## Calidad y seguridad

- **Cerca de 900 pruebas automatizadas:** 488 de backend (pytest) y más de 400
  de frontend (Vitest y Testing Library).
- **Entornos separados** de desarrollo, staging y producción, con el mismo
  motor de base de datos (PostgreSQL) en todos.
- **Autenticación JWT con roles** y bloqueo temporal tras varios intentos de
  inicio de sesión fallidos.
- **Protección de datos de menores:**
  - Las fotos se revalidan y se vuelven a codificar en el servidor, lo que
    elimina los metadatos, incluida la ubicación GPS.
  - La detección de rostro corre en el dispositivo.
  - Hay una política de privacidad con un responsable de los datos.
- **Carga de Excel segura:** `defusedxml` evita archivos armados para colgar el
  servidor.
- **Dependencias fijadas,** incluidas las indirectas, para que producción corra
  exactamente lo que se probó.
- **Migraciones versionadas y health check** que compara la revisión de base de
  datos aplicada con la esperada.
- **Procedimientos documentados** de despliegue, respaldo y restauración
  ([`docs/`](docs)).

---

## Instalación local

### Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt

cp .env.development.example .env.development   # edita DATABASE_URL
createdb handball_cup
flask --app run:app db upgrade
flask --app run:app seed-all
flask --app run:app run --debug --port 5001
```

> En macOS el puerto 5000 lo ocupa AirPlay; por eso se usa el 5001.
> No guardes la base de datos en `/tmp`: macOS la borra al reiniciar.

### Frontend

```bash
cd frontend
npm install
cp .env.example .env              # VITE_API_URL=http://localhost:5001/api/v1
npm run dev                       # http://localhost:5173
```

### Pruebas

```bash
cd backend && source venv/bin/activate && pytest
cd frontend && npx vitest run
```

---

## Variables de entorno

### Backend

| Variable | Descripción |
| --- | --- |
| `FLASK_ENV` | `development` o `production` |
| `SECRET_KEY` | clave secreta de Flask |
| `JWT_SECRET_KEY` | clave para firmar los JWT (32 caracteres o más) |
| `DATABASE_URL` | cadena de conexión de PostgreSQL |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | cuenta de administrador |
| `CORS_ORIGINS` | dominios del frontend permitidos, separados por comas |

### Frontend

| Variable | Descripción |
| --- | --- |
| `VITE_API_URL` | URL base del backend, incluido `/api/v1` |
| `VITE_SITE_URL` | URL pública del sitio |
| `VITE_INSTAGRAM_URL`, `VITE_YOUTUBE_URL`, … | redes sociales (opcionales; también se editan desde el panel) |

---

## Despliegue

1. **Supabase:** crea el proyecto y usa la cadena del *Session pooler* como
   `DATABASE_URL`. La conexión directa es solo IPv6 y Render no la alcanza.
2. **Render:** crea un Blueprint con `backend/render.yaml`. Las migraciones se
   aplican solas en cada build.
3. **Vercel:** usa `frontend` como directorio raíz. `vercel.json` ya incluye el
   rewrite para la SPA.
4. Incluye el dominio de Vercel en `CORS_ORIGINS`.

Guía completa: [`docs/DEPLOY_CHECKLIST.md`](docs/DEPLOY_CHECKLIST.md) ·
Respaldos: [`docs/DB_BACKUP_RESTORE.md`](docs/DB_BACKUP_RESTORE.md) ·
Backend: [`backend/README.md`](backend/README.md)

---

## Autor

**David Alejandro Orozco Reales** — diseño, desarrollo, despliegue y operación
de la plataforma durante el torneo.
GitHub: [@FreedPandorad78](https://github.com/FreedPandorad78)

---

## Derechos de autor

© 2026 David Alejandro Orozco Reales. Todos los derechos reservados.

Este repositorio se publica solo para consulta. No se concede ninguna licencia
para usar, copiar, modificar ni distribuir el código, total o parcialmente, sin
autorización escrita del autor. Para licenciar la plataforma para otro torneo o
evento, contacta al autor a través de GitHub.

Los logos, fotografías, el reglamento y los nombres de la Medellín Handball Cup
y de sus patrocinadores pertenecen a sus respectivos titulares.
