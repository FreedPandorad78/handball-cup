import os
import tempfile

import pytest

# Configurar el entorno ANTES de importar la app (config.py lee env al importar).
os.environ.setdefault("FLASK_ENV", "development")
os.environ["ADMIN_USERNAME"] = "admin"
os.environ["ADMIN_PASSWORD"] = "secret-password-123456789012345"
os.environ["JWT_SECRET_KEY"] = "test-jwt-secret-key-con-longitud-adecuada-123"
os.environ["SECRET_KEY"] = "test-secret"


@pytest.fixture()
def app():
    db_fd, db_path = tempfile.mkstemp(suffix=".db")
    os.environ["DATABASE_URL"] = f"sqlite:///{db_path}"

    from app import create_app
    from app.extensions import db

    application = create_app("development")
    application.config["SQLALCHEMY_DATABASE_URI"] = f"sqlite:///{db_path}"

    with application.app_context():
        db.create_all()

    yield application

    os.close(db_fd)
    os.remove(db_path)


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
