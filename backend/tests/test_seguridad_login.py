"""Freno de fuerza bruta en el login y política de contraseñas."""

import pytest

from app.utils import rate_limit


@pytest.fixture(autouse=True)
def _limpiar_contador():
    """El contador vive en memoria del proceso: se aísla entre tests."""
    rate_limit.reiniciar()
    yield
    rate_limit.reiniciar()


def _login(client, username, password):
    return client.post(
        "/api/v1/auth/login", json={"username": username, "password": password}
    )


def test_bloquea_tras_demasiados_intentos_fallidos(client):
    for _ in range(rate_limit.MAX_INTENTOS):
        assert _login(client, "admin", "mala").status_code == 401

    bloqueado = _login(client, "admin", "mala")
    assert bloqueado.status_code == 429
    assert "Retry-After" in bloqueado.headers
    assert "intentos fallidos" in bloqueado.get_json()["error"]


def test_el_bloqueo_alcanza_a_la_contrasena_correcta(client):
    """Si no, bastaría con seguir probando hasta acertar."""
    for _ in range(rate_limit.MAX_INTENTOS):
        _login(client, "admin", "mala")
    r = _login(client, "admin", "secret-password-123456789012345")
    assert r.status_code == 429


def test_un_login_correcto_limpia_los_fallos(client):
    """El planillero que se equivoca tecleando no se queda afuera."""
    for _ in range(rate_limit.MAX_INTENTOS - 1):
        _login(client, "admin", "mala")

    assert _login(client, "admin", "secret-password-123456789012345").status_code == 200

    # El contador volvió a cero: hay cupo completo otra vez.
    for _ in range(rate_limit.MAX_INTENTOS - 1):
        assert _login(client, "admin", "mala").status_code == 401
    assert _login(client, "admin", "secret-password-123456789012345").status_code == 200


def test_el_bloqueo_no_alcanza_a_otro_usuario(client, app):
    """Fallar con un usuario no puede dejar afuera a los demás."""
    from app.extensions import db
    from app.models import Planillero

    with app.app_context():
        p = Planillero(nombre="Ana", username="ana")
        p.set_password("clave-larga-1")
        db.session.add(p)
        db.session.commit()

    for _ in range(rate_limit.MAX_INTENTOS + 2):
        _login(client, "admin", "mala")

    assert _login(client, "ana", "clave-larga-1").status_code == 200


def test_contrasena_corta_rechazada_al_crear(client, auth):
    r = client.post(
        "/api/v1/planilleros",
        headers=auth,
        json={"nombre": "Corta", "username": "corta", "password": "1234"},
    )
    assert r.status_code == 422
    assert "8 caracteres" in r.get_json()["error"]["details"]["password"]


def test_contrasena_corta_rechazada_al_actualizar(client, auth):
    creado = client.post(
        "/api/v1/planilleros",
        headers=auth,
        json={"nombre": "Larga", "username": "larga", "password": "clave-valida"},
    )
    assert creado.status_code == 201
    pid = creado.get_json()["data"]["id"]

    r = client.put(
        f"/api/v1/planilleros/{pid}", headers=auth, json={"password": "123"}
    )
    assert r.status_code == 422
