"""Jugador sin número de camiseta («s/n», 2026-11-27): el partido, el acta,
las estadísticas y el Excel siguen funcionando aunque haya jugadores sin número."""

A = "/api/v1"


def _sin_numero(app, equipo_id, nombre="Pedro Sin"):
    from app.extensions import db
    from app.models import Jugador

    with app.app_context():
        j = Jugador(nombre=nombre, numero_camiseta=None, equipo_id=equipo_id)
        db.session.add(j)
        db.session.commit()
        return j.id


def _gol(client, auth, seed, jugador_id, minuto=3):
    r = client.post(
        f"{A}/eventos",
        headers=auth,
        json={"partido_id": seed["p"], "equipo_id": seed["e1"], "jugador_id": jugador_id, "tipo": "GOL", "minuto": minuto},
    )
    assert r.status_code == 201, r.get_json()


def test_partido_con_jugador_sin_numero(client, auth, seed, app):
    sn = _sin_numero(app, seed["e1"])
    _gol(client, auth, seed, sn, 3)
    _gol(client, auth, seed, seed["j1"], 4)

    acta = client.get(f"{A}/partidos/{seed['p']}/acta", headers=auth)
    assert acta.status_code == 200
    detalle = client.get(f"{A}/partidos/{seed['p']}/detalle")
    assert detalle.status_code == 200, detalle.get_json()
    jugadores = client.get(f"{A}/jugadores?equipo_id={seed['e1']}").get_json()["data"]
    assert [j["numero_camiseta"] for j in jugadores] == [7, None]


def test_admin_crea_y_deja_sin_numero(client, auth, seed):
    r = client.post(f"{A}/jugadores", headers=auth, json={"nombre": "Nuevo Sin", "equipo_id": seed["e1"]})
    assert r.status_code == 201, r.get_json()
    assert r.get_json()["data"]["numero_camiseta"] is None
    # Dos sin número en el mismo equipo no chocan.
    r = client.post(f"{A}/jugadores", headers=auth, json={"nombre": "Otro Sin", "equipo_id": seed["e1"], "numero_camiseta": None})
    assert r.status_code == 201
    # Quitarle el número a uno que lo tenía.
    r = client.put(f"{A}/jugadores/{seed['j1']}", headers=auth, json={"numero_camiseta": None})
    assert r.status_code == 200 and r.get_json()["data"]["numero_camiseta"] is None
    # Y el número repetido sigue sin dejarse.
    r = client.post(f"{A}/jugadores", headers=auth, json={"nombre": "Repe", "equipo_id": seed["e2"], "numero_camiseta": 9})
    assert r.status_code == 409


def test_excel_del_torneo_con_jugador_sin_numero(client, auth, seed, app):
    sn = _sin_numero(app, seed["e1"])
    _gol(client, auth, seed, sn)
    r = client.get(f"{A}/reportes/torneo.xlsx", headers=auth)
    assert r.status_code == 200
