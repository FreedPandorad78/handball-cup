import os
import tempfile

import pytest

# Configurar el entorno ANTES de importar la app (config.py lee env al importar).
os.environ.setdefault("FLASK_ENV", "development")
os.environ["ADMIN_USERNAME"] = "admin"
os.environ["ADMIN_PASSWORD"] = "secret-password-123456789012345"
os.environ["JWT_SECRET_KEY"] = "test-jwt-secret-key-con-longitud-adecuada-123"
os.environ["SECRET_KEY"] = "test-secret"
# Fotos de la inscripción en una carpeta temporal propia de la corrida.
os.environ["STORAGE_BACKEND"] = "local"
os.environ["LOCAL_STORAGE_DIR"] = tempfile.mkdtemp(prefix="mhc-archivos-")


# DB de pruebas fija para toda la sesión (el engine de Flask-SQLAlchemy se
# vincula en el primer create_app; el aislamiento se logra reseteando el esquema
# en cada test con drop_all/create_all).
#
# Por defecto usa SQLite (rápido, sin dependencias). Para correr la misma suite
# contra PostgreSQL —obligatorio antes de desplegar— exportá TEST_DATABASE_URL:
#   TEST_DATABASE_URL=postgresql://user:pass@localhost:5432/handball_cup_test \
#     python -m pytest tests/ -q
_TEST_URL = os.environ.get("TEST_DATABASE_URL", "").strip()
if _TEST_URL:
    os.environ["DATABASE_URL"] = _TEST_URL
else:
    _DB_FD, _DB_PATH = tempfile.mkstemp(suffix=".db")
    os.environ["DATABASE_URL"] = f"sqlite:///{_DB_PATH}"


def _sellar_alembic(db):
    """Marca la base de tests con la revisión `head` de las migraciones.

    Los tests crean el esquema con `create_all()`, que no deja el sello de
    Alembic. Sin él, /health/db lo reporta —con razón— como «base sin migrar».
    Sellarla hace que la base de tests se parezca a una desplegada de verdad.
    """
    from alembic.script import ScriptDirectory
    from sqlalchemy import text

    from app.config import BASE_DIR

    head = ScriptDirectory(str(BASE_DIR / "migrations")).get_current_head()
    db.session.execute(text("DROP TABLE IF EXISTS alembic_version"))
    db.session.execute(
        text("CREATE TABLE alembic_version (version_num VARCHAR(32) NOT NULL)")
    )
    db.session.execute(
        text("INSERT INTO alembic_version (version_num) VALUES (:rev)"), {"rev": head}
    )
    db.session.commit()


@pytest.fixture()
def app():
    from app import create_app
    from app.extensions import db

    application = create_app("development")

    with application.app_context():
        db.drop_all()
        db.create_all()
        _sellar_alembic(db)

    yield application

    with application.app_context():
        db.session.remove()
        db.drop_all()


@pytest.fixture()
def client(app):
    return app.test_client()


@pytest.fixture()
def token(client):
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "admin", "password": "secret-password-123456789012345"},
    )
    return res.get_json()["access_token"]


@pytest.fixture()
def auth(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def seed(app):
    """Crea 2 equipos, jugadores y un partido EN_CURSO. Devuelve ids."""
    from app.extensions import db
    from app.models import Equipo, Jugador, Partido
    from datetime import date, time

    with app.app_context():
        e1 = Equipo(nombre="Local FC", categoria="CADETE_MASCULINO")
        e2 = Equipo(nombre="Visita FC", categoria="CADETE_MASCULINO")
        db.session.add_all([e1, e2])
        db.session.flush()
        j1 = Jugador(nombre="Juan", numero_camiseta=7, equipo_id=e1.id)
        j2 = Jugador(nombre="Luis", numero_camiseta=9, equipo_id=e2.id)
        db.session.add_all([j1, j2])
        p = Partido(
            equipo_local_id=e1.id,
            equipo_visitante_id=e2.id,
            fecha=date(2026, 8, 2),
            hora=time(15, 0),
            cancha="Central",
            categoria="CADETE_MASCULINO",
            fase="GRUPOS",
            estado="EN_CURSO",
        )
        db.session.add(p)
        db.session.commit()
        return {"e1": e1.id, "e2": e2.id, "j1": j1.id, "j2": j2.id, "p": p.id}


def mvp_para(app, partido_id):
    """Un jugador del equipo local para cerrar el acta (el MVP es obligatorio)."""
    from app.extensions import db
    from app.models import Jugador, Partido

    with app.app_context():
        p = db.session.get(Partido, partido_id)
        j = Jugador.query.filter_by(equipo_id=p.equipo_local_id).first()
        if not j:
            j = Jugador(nombre="Figura del partido", numero_camiseta=10, equipo_id=p.equipo_local_id)
            db.session.add(j)
            db.session.commit()
        return j.id
