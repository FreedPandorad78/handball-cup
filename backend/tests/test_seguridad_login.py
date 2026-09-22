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


# --- Revocación de sesión ------------------------------------------------

def _crear_planillero(app, username="ana", password="clave-larga-1"):
    from app.extensions import db
    from app.models import Planillero

    with app.app_context():
        p = Planillero(nombre="Ana", username=username)
        p.set_password(password)
        db.session.add(p)
        db.session.commit()
        return p.id


def _desactivar(app, planillero_id):
    from app.extensions import db
    from app.models import Planillero

    with app.app_context():
        db.session.get(Planillero, planillero_id).activo = False
        db.session.commit()


def test_desactivar_un_planillero_corta_su_sesion_en_curso(client, app, seed):
    """El token ya emitido deja de servir, sin esperar a que expire."""
    pid = _crear_planillero(app)
    token = _login(client, "ana", "clave-larga-1").get_json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    evento = {
        "partido_id": seed["p"],
        "equipo_id": seed["e1"],
        "jugador_id": seed["j1"],
        "tipo": "GOL",
        "minuto": 5,
    }
    assert client.post("/api/v1/eventos", headers=headers, json=evento).status_code == 201

    _desactivar(app, pid)

    rechazado = client.post("/api/v1/eventos", headers=headers, json=evento)
    assert rechazado.status_code == 401
    assert "desactivado" in rechazado.get_json()["error"]["message"]


def test_la_revocacion_tambien_aplica_a_protected_me(client, app):
    """Si no, el frontend lo daría por logueado y fallaría en cada acción."""
    pid = _crear_planillero(app)
    token = _login(client, "ana", "clave-larga-1").get_json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    assert client.get("/api/v1/protected/me", headers=headers).status_code == 200
    _desactivar(app, pid)
    assert client.get("/api/v1/protected/me", headers=headers).status_code == 401


def test_borrar_un_planillero_tambien_invalida_su_token(client, app):
    from app.extensions import db
    from app.models import Planillero

    pid = _crear_planillero(app)
    token = _login(client, "ana", "clave-larga-1").get_json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    with app.app_context():
        db.session.delete(db.session.get(Planillero, pid))
        db.session.commit()

    assert client.get("/api/v1/protected/me", headers=headers).status_code == 401


def test_el_admin_no_se_ve_afectado(client):
    """El ADMIN vive en variables de entorno: no se le consulta la base."""
    token = _login(client, "admin", "secret-password-123456789012345").get_json()[
        "access_token"
    ]
    r = client.get(
        "/api/v1/protected/me", headers={"Authorization": f"Bearer {token}"}
    )
    assert r.status_code == 200
    assert r.get_json()["role"] == "ADMIN"


def test_contrasena_con_tilde_devuelve_401_y_no_revienta(client):
    """`hmac.compare_digest` sobre str solo admite ASCII.

    Con una clave con ñ o tilde el login tiraba TypeError -> 500. En un torneo
    en Colombia eso no es un caso raro: es el caso normal.
    """
    r = _login(client, "admin", "contraseña-equivocada")
    assert r.status_code == 401


def test_admin_puede_entrar_con_una_clave_que_lleva_tilde(monkeypatch, app, client):
    """El fondo del bug: con clave acentuada el organizador no entraba nunca."""
    clave = "ñandú-Medellín-2026"
    app.config["ADMIN_PASSWORD"] = clave

    assert _login(client, "admin", clave).status_code == 200
    assert _login(client, "admin", "otra-cosa").status_code == 401
