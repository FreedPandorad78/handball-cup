"""Mesa de control: 2 planilleros por partido, acceso restringido y doble firma."""


def _crear_planillero(app, username, nombre=None):
    from app.extensions import db
    from app.models import Planillero

    with app.app_context():
        p = Planillero(nombre=nombre or username, username=username)
        p.set_password("clave123")
        db.session.add(p)
        db.session.commit()
        return p.id


def _login(client, username, password="clave123"):
    r = client.post(
        "/api/v1/auth/login", json={"username": username, "password": password}
    )
    return {"Authorization": f"Bearer {r.get_json()['access_token']}"}


def _asignar(client, auth, partido_id, anotador_id, cronometrista_id):
    return client.post(
        f"/api/v1/partidos/{partido_id}/planilleros",
        headers=auth,
        json={
            "planilleros": [
                {"planillero_id": anotador_id, "rol": "ANOTADOR"},
                {"planillero_id": cronometrista_id, "rol": "CRONOMETRISTA"},
            ]
        },
    )


def test_asignar_mesa_de_dos_planilleros(client, app, auth, seed):
    a = _crear_planillero(app, "ana", "Ana Gómez")
    b = _crear_planillero(app, "luis", "Luis Paz")

    r = _asignar(client, auth, seed["p"], a, b)
    assert r.status_code == 200

    mesa = {m["rol"]: m["nombre"] for m in r.get_json()["data"]["planilleros"]}
    assert mesa == {"ANOTADOR": "Ana Gómez", "CRONOMETRISTA": "Luis Paz"}


def test_no_se_puede_asignar_la_misma_persona_a_los_dos_puestos(
    client, app, auth, seed
):
    a = _crear_planillero(app, "ana")
    r = _asignar(client, auth, seed["p"], a, a)
    assert r.status_code == 422


def test_reasignar_reemplaza_la_mesa_sin_acumular(client, app, auth, seed):
    a, b, c = (
        _crear_planillero(app, "ana"),
        _crear_planillero(app, "luis"),
        _crear_planillero(app, "sara"),
    )
    _asignar(client, auth, seed["p"], a, b)
    r = _asignar(client, auth, seed["p"], a, c)
    assert len(r.get_json()["data"]["planilleros"]) == 2


def test_planillero_no_asignado_no_puede_registrar_eventos(client, app, auth, seed):
    """El planillero de otra cancha no toca esta acta."""
    a, b = _crear_planillero(app, "ana"), _crear_planillero(app, "luis")
    _crear_planillero(app, "intruso")
    _asignar(client, auth, seed["p"], a, b)

    r = client.post(
        "/api/v1/eventos",
        headers=_login(client, "intruso"),
        json={
            "partido_id": seed["p"],
            "equipo_id": seed["e1"],
            "jugador_id": seed["j1"],
            "tipo": "GOL",
            "minuto": 5,
        },
    )
    assert r.status_code == 403
    assert r.get_json()["error"]["code"] == "FORBIDDEN"


def test_planillero_asignado_si_puede_registrar_eventos(client, app, auth, seed):
    a, b = _crear_planillero(app, "ana"), _crear_planillero(app, "luis")
    _asignar(client, auth, seed["p"], a, b)

    r = client.post(
        "/api/v1/eventos",
        headers=_login(client, "ana"),
        json={
            "partido_id": seed["p"],
            "equipo_id": seed["e1"],
            "jugador_id": seed["j1"],
            "tipo": "GOL",
            "minuto": 5,
        },
    )
    assert r.status_code == 201


def test_partido_sin_mesa_queda_abierto_a_cualquier_planillero(client, app, seed):
    """Compatibilidad: los partidos previos a la asignación se siguen planillando."""
    _crear_planillero(app, "ana")
    r = client.post(
        "/api/v1/eventos",
        headers=_login(client, "ana"),
        json={
            "partido_id": seed["p"],
            "equipo_id": seed["e1"],
            "jugador_id": seed["j1"],
            "tipo": "GOL",
            "minuto": 5,
        },
    )
    assert r.status_code == 201


def test_mios_filtra_los_partidos_de_la_mesa(client, app, auth, seed):
    from datetime import date, time

    from app.extensions import db
    from app.models import Partido

    a, b = _crear_planillero(app, "ana"), _crear_planillero(app, "luis")
    otro = _crear_planillero(app, "sara")

    # Segundo partido, con una mesa que NO incluye a Ana.
    with app.app_context():
        p2 = Partido(
            equipo_local_id=seed["e1"],
            equipo_visitante_id=seed["e2"],
            fecha=date(2026, 8, 2),
            hora=time(17, 0),
            cancha="Auxiliar",
            categoria="CADETE_MASCULINO",
            fase="GRUPOS",
            estado="EN_CURSO",
        )
        db.session.add(p2)
        db.session.commit()
        p2_id = p2.id

    _asignar(client, auth, seed["p"], a, b)
    _asignar(client, auth, p2_id, otro, b)

    r = client.get("/api/v1/partidos?mios=1", headers=_login(client, "ana"))
    ids = [p["id"] for p in r.get_json()["data"]]
    assert ids == [seed["p"]]


def test_el_acta_se_firma_con_los_dos_planilleros(client, app, auth, seed):
    from app.extensions import db
    from app.models import Arbitro

    a, b = _crear_planillero(app, "ana", "Ana Gómez"), _crear_planillero(
        app, "luis", "Luis Paz"
    )
    _asignar(client, auth, seed["p"], a, b)

    with app.app_context():
        a1, a2 = Arbitro(nombre="Arb 1"), Arbitro(nombre="Arb 2")
        db.session.add_all([a1, a2])
        db.session.commit()
        ids = [a1.id, a2.id]

    client.post(
        f"/api/v1/partidos/{seed['p']}/arbitros", headers=auth, json={"arbitro_ids": ids}
    )
    # Sin escribir ningún nombre: la firma sale de la mesa asignada.
    r = client.post(f"/api/v1/partidos/{seed['p']}/finalizar", headers=auth, json={"mvp_jugador_id": seed["j1"]})
    assert r.status_code == 200
    # Sin puestos (2026-11-29): solo los nombres.
    assert r.get_json()["data"]["planillero_nombre"] == "Ana Gómez y Luis Paz"


def test_sin_mesa_el_cierre_sigue_pidiendo_el_nombre(client, app, auth, seed):
    from app.extensions import db
    from app.models import Arbitro

    with app.app_context():
        a1, a2 = Arbitro(nombre="Arb 1"), Arbitro(nombre="Arb 2")
        db.session.add_all([a1, a2])
        db.session.commit()
        ids = [a1.id, a2.id]

    client.post(
        f"/api/v1/partidos/{seed['p']}/arbitros", headers=auth, json={"arbitro_ids": ids}
    )
    r = client.post(f"/api/v1/partidos/{seed['p']}/finalizar", headers=auth, json={"mvp_jugador_id": seed["j1"]})
    assert r.status_code == 422
    assert "planillero_nombre" in r.get_json()["error"]["details"]


# --- Mesa de 1 o 2 personas, sin puestos (2026-11-29) --------------------------------


def test_mesa_de_una_sola_persona(client, app, auth, seed):
    a = _crear_planillero(app, "ana", "Ana Gómez")
    r = client.post(f"/api/v1/partidos/{seed['p']}/planilleros", headers=auth,
                    json={"planilleros": [{"planillero_id": a}]})
    assert r.status_code == 200, r.get_json()
    mesa = r.get_json()["data"]["planilleros"]
    assert [m["nombre"] for m in mesa] == ["Ana Gómez"]


def test_sin_rol_se_asigna_por_orden(client, app, auth, seed):
    a, b = _crear_planillero(app, "ana", "Ana Gómez"), _crear_planillero(app, "luis", "Luis Paz")
    r = client.post(f"/api/v1/partidos/{seed['p']}/planilleros", headers=auth,
                    json={"planilleros": [{"planillero_id": a}, {"planillero_id": b}]})
    assert r.status_code == 200
    mesa = {m["rol"]: m["nombre"] for m in r.get_json()["data"]["planilleros"]}
    assert mesa == {"ANOTADOR": "Ana Gómez", "CRONOMETRISTA": "Luis Paz"}


def test_mesa_vacia_o_de_tres_no(client, app, auth, seed):
    a, b, c = (_crear_planillero(app, n) for n in ("ana", "luis", "sara"))
    for lista in ([], [{"planillero_id": x} for x in (a, b, c)]):
        r = client.post(f"/api/v1/partidos/{seed['p']}/planilleros", headers=auth, json={"planilleros": lista})
        assert r.status_code == 422


def test_con_una_persona_el_acta_se_firma_con_su_nombre(client, app, auth, seed):
    from app.extensions import db
    from app.models import Arbitro

    a = _crear_planillero(app, "ana", "Ana Gómez")
    client.post(f"/api/v1/partidos/{seed['p']}/planilleros", headers=auth, json={"planilleros": [{"planillero_id": a}]})
    with app.app_context():
        a1, a2 = Arbitro(nombre="Arb 1"), Arbitro(nombre="Arb 2")
        db.session.add_all([a1, a2])
        db.session.commit()
        ids = [a1.id, a2.id]
    client.post(f"/api/v1/partidos/{seed['p']}/arbitros", headers=auth, json={"arbitro_ids": ids})
    r = client.post(f"/api/v1/partidos/{seed['p']}/finalizar", headers=auth, json={"mvp_jugador_id": seed["j1"]})
    assert r.status_code == 200 and r.get_json()["data"]["planillero_nombre"] == "Ana Gómez"

