"""Tests de acceso por rol: ADMIN vs PLANILLERO."""


def _crear_planillero(app, username="plan1", password="clave123"):
    from app.extensions import db
    from app.models import Planillero

    with app.app_context():
        p = Planillero(nombre="Plan Uno", username=username)
        p.set_password(password)
        db.session.add(p)
        db.session.commit()
    return username, password


def _login(client, username, password):
    return client.post(
        "/api/v1/auth/login", json={"username": username, "password": password}
    )


def test_login_admin_role(client):
    r = _login(client, "admin", "secret-password-123456789012345")
    assert r.status_code == 200
    assert r.get_json()["role"] == "ADMIN"


def test_login_planillero_role(client, app):
    u, pw = _crear_planillero(app)
    r = _login(client, u, pw)
    assert r.status_code == 200
    assert r.get_json()["role"] == "PLANILLERO"


def test_planillero_no_puede_crear_equipo(client, app):
    u, pw = _crear_planillero(app)
    token = _login(client, u, pw).get_json()["access_token"]
    r = client.post(
        "/api/v1/equipos",
        headers={"Authorization": f"Bearer {token}"},
        json={"nombre": "X", "categoria": "CADETE_MASCULINO"},
    )
    assert r.status_code == 403
    assert r.get_json()["error"]["code"] == "FORBIDDEN"


def test_admin_si_puede_crear_equipo(client):
    token = _login(client, "admin", "secret-password-123456789012345").get_json()[
        "access_token"
    ]
    r = client.post(
        "/api/v1/equipos",
        headers={"Authorization": f"Bearer {token}"},
        json={"nombre": "Equipo Admin", "categoria": "CADETE_MASCULINO"},
    )
    assert r.status_code == 201


def test_planillero_si_puede_registrar_evento(client, app, seed):
    u, pw = _crear_planillero(app)
    token = _login(client, u, pw).get_json()["access_token"]
    r = client.post(
        "/api/v1/eventos",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "partido_id": seed["p"],
            "equipo_id": seed["e1"],
            "jugador_id": seed["j1"],
            "tipo": "GOL",
            "minuto": 5,
        },
    )
    assert r.status_code == 201


def test_exclusiones_tercera_descalifica(client, app, seed):
    """3 exclusiones de 2min => el jugador queda descalificado (no anota)."""
    token = _login(client, "admin", "secret-password-123456789012345").get_json()[
        "access_token"
    ]
    h = {"Authorization": f"Bearer {token}"}
    base = {
        "partido_id": seed["p"],
        "equipo_id": seed["e1"],
        "jugador_id": seed["j1"],
        "tipo": "EXCLUSION_2MIN",
    }
    assert client.post("/api/v1/eventos", headers=h, json={**base, "minuto": 3}).status_code == 201
    assert client.post("/api/v1/eventos", headers=h, json={**base, "minuto": 9}).status_code == 201
    r3 = client.post("/api/v1/eventos", headers=h, json={**base, "minuto": 15})
    assert r3.status_code == 201
    assert r3.get_json()["data"]["descalificado"] is True
    # Ya descalificado: no puede anotar.
    gol = client.post(
        "/api/v1/eventos",
        headers=h,
        json={
            "partido_id": seed["p"],
            "equipo_id": seed["e1"],
            "jugador_id": seed["j1"],
            "tipo": "GOL",
            "minuto": 20,
        },
    )
    assert gol.status_code == 409
