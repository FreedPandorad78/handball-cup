"""Cuentas del panel (tabla `usuarios`) y permisos de los roles nuevos.

ORGANIZADOR = todo lo del ADMIN menos manejar cuentas y reabrir actas.
DELEGADO y ESTADISTICAS todavía no tienen panel: por ahora solo entran y no
pueden tocar nada de la gestión ni de la planilla.
"""

import pytest

CLAVE = "clave-segura-1"


def _bearer(token):
    return {"Authorization": f"Bearer {token}"}


def _login(client, username, password=CLAVE):
    return client.post(
        "/api/v1/auth/login", json={"username": username, "password": password}
    )


def _crear_cuenta(client, auth, username, rol, password=CLAVE, nombre=None):
    return client.post(
        "/api/v1/usuarios",
        headers=auth,
        json={
            "nombre": nombre or username.title(),
            "username": username,
            "password": password,
            "rol": rol,
        },
    )


def _token_de(client, auth, username, rol):
    assert _crear_cuenta(client, auth, username, rol).status_code == 201
    r = _login(client, username)
    assert r.status_code == 200, r.get_json()
    return r.get_json()["access_token"]


@pytest.fixture()
def organizador(client, auth):
    return _bearer(_token_de(client, auth, "orga", "ORGANIZADOR"))


# --- Alta de cuentas y login -------------------------------------------------


@pytest.mark.parametrize("rol", ["ORGANIZADOR", "DELEGADO", "ESTADISTICAS"])
def test_admin_crea_cuenta_y_esta_entra_con_su_rol(client, auth, rol):
    r = _crear_cuenta(client, auth, "persona", rol)
    assert r.status_code == 201
    cuenta = r.get_json()["data"]
    assert cuenta["rol"] == rol
    assert cuenta["activo"] is True
    assert "password" not in cuenta and "password_hash" not in cuenta

    login = _login(client, "persona")
    assert login.status_code == 200
    assert login.get_json()["role"] == rol

    me = client.get("/api/v1/protected/me", headers=_bearer(login.get_json()["access_token"]))
    assert me.get_json() == {"identity": "persona", "role": rol}


def test_login_de_cuenta_ignora_mayusculas(client, auth):
    """El celular pone mayúscula inicial: «Orga» debe entrar como «orga»."""
    _crear_cuenta(client, auth, "Orga", "ORGANIZADOR")
    assert _login(client, "ORGA").status_code == 200


def test_login_cuenta_con_clave_incorrecta(client, auth):
    _crear_cuenta(client, auth, "orga", "ORGANIZADOR")
    assert _login(client, "orga", "otra-clave-xx").status_code == 401


def test_cuenta_inactiva_no_entra(client, auth):
    cuenta = _crear_cuenta(client, auth, "orga", "ORGANIZADOR").get_json()["data"]
    client.put(f"/api/v1/usuarios/{cuenta['id']}", headers=auth, json={"activo": False})
    assert _login(client, "orga").status_code == 401


def test_desactivar_corta_la_sesion_abierta(client, auth):
    """El token ya emitido deja de servir apenas se desactiva la cuenta."""
    cuenta = _crear_cuenta(client, auth, "orga", "ORGANIZADOR").get_json()["data"]
    token = _login(client, "orga").get_json()["access_token"]
    assert client.get("/api/v1/protected/me", headers=_bearer(token)).status_code == 200

    client.put(f"/api/v1/usuarios/{cuenta['id']}", headers=auth, json={"activo": False})
    assert client.get("/api/v1/protected/me", headers=_bearer(token)).status_code == 401


def test_cambiar_el_rol_invalida_el_token_viejo(client, auth):
    """Un organizador bajado a delegado no sigue administrando con su token."""
    cuenta = _crear_cuenta(client, auth, "orga", "ORGANIZADOR").get_json()["data"]
    token = _login(client, "orga").get_json()["access_token"]

    client.put(f"/api/v1/usuarios/{cuenta['id']}", headers=auth, json={"rol": "DELEGADO"})
    r = client.post(
        "/api/v1/equipos",
        headers=_bearer(token),
        json={"nombre": "X", "categoria": "CADETE_MASCULINO"},
    )
    assert r.status_code == 401
    # Con un login nuevo entra con el rol actual.
    assert _login(client, "orga").get_json()["role"] == "DELEGADO"


def test_cambiar_clave(client, auth):
    cuenta = _crear_cuenta(client, auth, "orga", "ORGANIZADOR").get_json()["data"]
    r = client.put(
        f"/api/v1/usuarios/{cuenta['id']}", headers=auth, json={"password": "nueva-clave-2"}
    )
    assert r.status_code == 200
    assert _login(client, "orga").status_code == 401
    assert _login(client, "orga", "nueva-clave-2").status_code == 200


def test_eliminar_cuenta(client, auth):
    cuenta = _crear_cuenta(client, auth, "orga", "ORGANIZADOR").get_json()["data"]
    assert client.delete(f"/api/v1/usuarios/{cuenta['id']}", headers=auth).status_code == 200
    assert client.get("/api/v1/usuarios", headers=auth).get_json()["data"] == []
    assert client.delete(f"/api/v1/usuarios/{cuenta['id']}", headers=auth).status_code == 404


def test_listar_filtra_por_rol(client, auth):
    _crear_cuenta(client, auth, "orga", "ORGANIZADOR")
    _crear_cuenta(client, auth, "profe", "DELEGADO")
    data = client.get("/api/v1/usuarios?rol=DELEGADO", headers=auth).get_json()["data"]
    assert [u["username"] for u in data] == ["profe"]
    assert client.get("/api/v1/usuarios?rol=OTRO", headers=auth).status_code == 422


# --- Validaciones ------------------------------------------------------------


@pytest.mark.parametrize(
    "cambios, campo",
    [
        ({"rol": "ADMIN"}, "rol"),
        ({"rol": "PLANILLERO"}, "rol"),
        ({"password": "corta"}, "password"),
        ({"username": "ab"}, "username"),
        ({"username": "con espacio"}, "username"),
        ({"nombre": "  "}, "nombre"),
    ],
)
def test_validaciones_al_crear(client, auth, cambios, campo):
    payload = {"nombre": "Ana", "username": "ana", "password": CLAVE, "rol": "ORGANIZADOR"}
    payload.update(cambios)
    r = client.post("/api/v1/usuarios", headers=auth, json=payload)
    assert r.status_code == 422
    assert campo in r.get_json()["error"]["details"]


def test_usuario_repetido_entre_cuentas(client, auth):
    _crear_cuenta(client, auth, "ana", "ORGANIZADOR")
    assert _crear_cuenta(client, auth, "ANA", "DELEGADO").status_code == 409


def test_usuario_no_puede_ser_el_del_admin(client, auth):
    assert _crear_cuenta(client, auth, "admin", "ORGANIZADOR").status_code == 409


def test_usuario_no_puede_repetir_el_de_un_planillero(client, auth):
    r = client.post(
        "/api/v1/planilleros",
        headers=auth,
        json={"nombre": "Plan", "username": "plan1", "password": CLAVE},
    )
    assert r.status_code == 201
    assert _crear_cuenta(client, auth, "plan1", "ORGANIZADOR").status_code == 409


def test_planillero_no_puede_repetir_el_de_una_cuenta(client, auth):
    _crear_cuenta(client, auth, "ana", "ORGANIZADOR")
    r = client.post(
        "/api/v1/planilleros",
        headers=auth,
        json={"nombre": "Ana", "username": "ana", "password": CLAVE},
    )
    assert r.status_code == 409


def test_renombrar_cuenta_a_usuario_ocupado(client, auth):
    _crear_cuenta(client, auth, "ana", "ORGANIZADOR")
    otra = _crear_cuenta(client, auth, "beto", "ORGANIZADOR").get_json()["data"]
    r = client.put(f"/api/v1/usuarios/{otra['id']}", headers=auth, json={"username": "ana"})
    assert r.status_code == 409
    # Conservar su propio usuario no choca consigo misma.
    r = client.put(f"/api/v1/usuarios/{otra['id']}", headers=auth, json={"username": "beto"})
    assert r.status_code == 200


# --- Qué puede hacer el ORGANIZADOR ------------------------------------------


def test_organizador_gestiona_el_torneo(client, organizador):
    r = client.post(
        "/api/v1/equipos",
        headers=organizador,
        json={"nombre": "Equipo Orga", "categoria": "CADETE_MASCULINO"},
    )
    assert r.status_code == 201
    r = client.post(
        "/api/v1/agenda/actividades",
        headers=organizador,
        json={"titulo": "Inauguración", "fecha": "2026-12-16", "hora_inicio": "08:00", "tipo": "CEREMONIA"},
    )
    assert r.status_code == 201, r.get_json()


def test_organizador_ve_marcador_en_vivo(client, organizador, seed, auth):
    client.post(
        "/api/v1/eventos",
        headers=auth,
        json={"partido_id": seed["p"], "equipo_id": seed["e1"], "jugador_id": seed["j1"], "tipo": "GOL", "minuto": 3},
    )
    # El público también lo ve en vivo (desde 17-dic-2026).
    publico = client.get(f"/api/v1/partidos/{seed['p']}").get_json()["data"]
    assert publico["goles_local"] == 1
    orga = client.get(f"/api/v1/partidos/{seed['p']}", headers=organizador).get_json()["data"]
    assert orga["goles_local"] == 1


def test_organizador_planilla_aunque_el_partido_tenga_mesa(client, organizador, seed, auth):
    """Como el admin, no queda atado a la mesa asignada."""
    ids = []
    for u in ("plan1", "plan2"):
        r = client.post(
            "/api/v1/planilleros", headers=auth, json={"nombre": u, "username": u, "password": CLAVE}
        )
        ids.append(r.get_json()["data"]["id"])
    r = client.post(
        f"/api/v1/partidos/{seed['p']}/planilleros",
        headers=organizador,
        json={"planilleros": [
            {"planillero_id": ids[0], "rol": "ANOTADOR"},
            {"planillero_id": ids[1], "rol": "CRONOMETRISTA"},
        ]},
    )
    assert r.status_code == 200, r.get_json()

    r = client.post(
        "/api/v1/eventos",
        headers=organizador,
        json={"partido_id": seed["p"], "equipo_id": seed["e1"], "jugador_id": seed["j1"], "tipo": "GOL", "minuto": 5},
    )
    assert r.status_code == 201
    assert client.get(f"/api/v1/partidos/{seed['p']}/acta", headers=organizador).status_code == 200


def test_organizador_ve_la_lista_de_planilleros_pero_no_los_maneja(client, organizador):
    assert client.get("/api/v1/planilleros", headers=organizador).status_code == 200
    r = client.post(
        "/api/v1/planilleros",
        headers=organizador,
        json={"nombre": "X", "username": "xx1", "password": CLAVE},
    )
    assert r.status_code == 403


def test_organizador_no_maneja_cuentas(client, organizador):
    assert client.get("/api/v1/usuarios", headers=organizador).status_code == 403
    r = client.post(
        "/api/v1/usuarios",
        headers=organizador,
        json={"nombre": "Y", "username": "yy1", "password": CLAVE, "rol": "ORGANIZADOR"},
    )
    assert r.status_code == 403


def test_organizador_no_reabre_actas(client, organizador, seed):
    r = client.post(
        f"/api/v1/partidos/{seed['p']}/reabrir", headers=organizador, json={"motivo": "x"}
    )
    assert r.status_code == 403


# --- DELEGADO y ESTADISTICAS: sin permisos de gestión ni de planilla ----------


@pytest.mark.parametrize("rol", ["DELEGADO", "ESTADISTICAS"])
def test_roles_sin_panel_no_gestionan_ni_planillan(client, auth, seed, rol):
    h = _bearer(_token_de(client, auth, "cuenta", rol))
    assert client.post(
        "/api/v1/equipos", headers=h, json={"nombre": "X", "categoria": "CADETE_MASCULINO"}
    ).status_code == 403
    assert client.post(
        "/api/v1/eventos",
        headers=h,
        json={"partido_id": seed["p"], "equipo_id": seed["e1"], "jugador_id": seed["j1"], "tipo": "GOL", "minuto": 1},
    ).status_code == 403
    assert client.get(f"/api/v1/partidos/{seed['p']}/acta", headers=h).status_code == 403
    assert client.get("/api/v1/usuarios", headers=h).status_code == 403
    assert client.get("/api/v1/planilleros", headers=h).status_code == 403


@pytest.mark.parametrize("rol", ["DELEGADO", "ESTADISTICAS"])
def test_roles_sin_panel_ven_lo_mismo_que_el_publico(client, auth, seed, rol):
    client.post(
        "/api/v1/eventos",
        headers=auth,
        json={"partido_id": seed["p"], "equipo_id": seed["e1"], "jugador_id": seed["j1"], "tipo": "GOL", "minuto": 3},
    )
    h = _bearer(_token_de(client, auth, "cuenta", rol))
    partido = client.get(f"/api/v1/partidos/{seed['p']}", headers=h).get_json()["data"]
    assert partido["goles_local"] == 1  # como el público: marcador en vivo
    assert client.get(f"/api/v1/eventos?partido_id={seed['p']}", headers=h).get_json()["data"] == []


def test_planillero_sigue_sin_manejar_cuentas(client, auth):
    client.post(
        "/api/v1/planilleros", headers=auth, json={"nombre": "P", "username": "plan9", "password": CLAVE}
    )
    h = _bearer(_login(client, "plan9").get_json()["access_token"])
    assert client.get("/api/v1/usuarios", headers=h).status_code == 403
