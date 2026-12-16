"""Reglas del reglamento del torneo (2026-12-15): serie de 7 m en la fase
final y tiempos muertos de la fase de grupos."""

API = "/api/v1"


def _fase(app, pid, fase):
    from app.extensions import db
    from app.models import Partido

    with app.app_context():
        db.session.get(Partido, pid).fase = fase
        db.session.commit()


def _arbitros(app, client, auth, pid):
    from app.extensions import db
    from app.models import Arbitro

    with app.app_context():
        a, b = Arbitro(nombre="Arb Uno"), Arbitro(nombre="Arb Dos")
        db.session.add_all([a, b])
        db.session.commit()
        ids = [a.id, b.id]
    client.post(f"{API}/partidos/{pid}/arbitros", headers=auth, json={"arbitro_ids": ids})


def _gol(client, auth, seed, equipo, jugador, minuto=3):
    r = client.post(f"{API}/eventos", headers=auth, json={"partido_id": seed["p"],
        "tipo": "GOL", "minuto": minuto, "equipo_id": seed[equipo], "jugador_id": seed[jugador]})
    assert r.status_code == 201, r.get_json()


def _cerrar(client, auth, seed, **extra):
    cuerpo = {"planillero_nombre": "Marta", "mvp_jugador_id": seed["j1"], **extra}
    return client.post(f"{API}/partidos/{seed['p']}/finalizar", headers=auth, json=cuerpo)


# --- Lanzamientos de 7 m ---------------------------------------------------

def test_final_empatada_exige_7m(client, app, auth, seed):
    _fase(app, seed["p"], "FINAL")
    _arbitros(app, client, auth, seed["p"])
    r = _cerrar(client, auth, seed)
    assert r.status_code == 422
    assert "lanzamientos_7m" in r.get_json()["error"]["details"]


def test_7m_no_pueden_quedar_iguales_ni_ser_basura(client, app, auth, seed):
    _fase(app, seed["p"], "TERCER_PUESTO")
    _arbitros(app, client, auth, seed["p"])
    for malo in ({"local": 3, "visitante": 3}, {"local": -1, "visitante": 2},
                 {"local": "4", "visitante": 2}, {"local": True, "visitante": 0}, [4, 3]):
        assert _cerrar(client, auth, seed, lanzamientos_7m=malo).status_code == 422


def test_final_empatada_con_7m_se_cierra_y_no_suma_goleadores(client, app, auth, seed):
    _fase(app, seed["p"], "FINAL")
    _gol(client, auth, seed, "e1", "j1")
    _gol(client, auth, seed, "e2", "j2")
    _arbitros(app, client, auth, seed["p"])
    r = _cerrar(client, auth, seed, lanzamientos_7m={"local": 4, "visitante": 3})
    assert r.status_code == 200, r.get_json()
    d = r.get_json()["data"]
    assert (d["goles_local"], d["goles_visitante"]) == (1, 1)
    assert (d["goles_7m_local"], d["goles_7m_visitante"]) == (4, 3)

    publico = client.get(f"{API}/partidos/{seed['p']}").get_json()["data"]
    assert publico["goles_7m_local"] == 4
    # Los goles de la serie no son goles de jugador.
    detalle = client.get(f"{API}/partidos/{seed['p']}/detalle").get_json()["data"]
    assert detalle["mvp"]["goles"] == 1


def test_en_grupos_el_empate_no_pide_7m(client, app, auth, seed):
    _arbitros(app, client, auth, seed["p"])
    r = _cerrar(client, auth, seed, lanzamientos_7m={"local": 4, "visitante": 3})
    assert r.status_code == 200, r.get_json()
    assert r.get_json()["data"]["goles_7m_local"] is None


def test_final_con_ganador_ignora_7m(client, app, auth, seed):
    _fase(app, seed["p"], "FINAL")
    _gol(client, auth, seed, "e1", "j1")
    _arbitros(app, client, auth, seed["p"])
    r = _cerrar(client, auth, seed, lanzamientos_7m={"local": 4, "visitante": 3})
    assert r.status_code == 200, r.get_json()
    assert r.get_json()["data"]["goles_7m_visitante"] is None


def test_en_juego_el_publico_no_ve_los_7m(client, seed):
    publico = client.get(f"{API}/partidos/{seed['p']}").get_json()["data"]
    assert publico["goles_7m_local"] is None


# --- Tiempos muertos -------------------------------------------------------

def _tm(client, auth, seed, minuto=5, equipo="e1"):
    return client.post(f"{API}/tiempos-muertos", headers=auth,
                       json={"partido_id": seed["p"], "equipo_id": seed[equipo], "minuto": minuto})


def test_grupos_un_tiempo_muerto_por_tiempo(client, auth, seed):
    assert _tm(client, auth, seed).status_code == 201
    r = _tm(client, auth, seed, minuto=8)
    assert r.status_code == 409
    assert "1 tiempo muerto por tiempo" in r.get_json()["error"]["message"]
    # El otro equipo tiene el suyo.
    assert _tm(client, auth, seed, equipo="e2").status_code == 201

    assert client.post(f"{API}/partidos/{seed['p']}/fin-primer-tiempo", headers=auth).status_code == 200
    assert client.post(f"{API}/partidos/{seed['p']}/iniciar-segundo-tiempo", headers=auth).status_code == 200
    assert _tm(client, auth, seed, minuto=20).status_code == 201
    assert _tm(client, auth, seed, minuto=25).status_code == 409


def test_fase_final_mantiene_tres_tiempos_muertos(client, app, auth, seed):
    _fase(app, seed["p"], "SEMIFINAL")
    for m in (2, 4, 6):
        assert _tm(client, auth, seed, minuto=m).status_code == 201
    assert _tm(client, auth, seed, minuto=8).status_code == 409
