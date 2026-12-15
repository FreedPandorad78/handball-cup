"""MVP del partido: lo elige la mesa al cerrar el acta (2026-12-15)."""

API = "/api/v1"


def _listo_para_cerrar(app, client, auth, pid):
    from app.extensions import db
    from app.models import Arbitro

    with app.app_context():
        a, b = Arbitro(nombre="Arb Uno"), Arbitro(nombre="Arb Dos")
        db.session.add_all([a, b])
        db.session.commit()
        ids = [a.id, b.id]
    client.post(f"{API}/partidos/{pid}/arbitros", headers=auth, json={"arbitro_ids": ids})


def _cerrar(client, auth, pid, mvp):
    cuerpo = {"planillero_nombre": "Marta"}
    if mvp is not None:
        cuerpo["mvp_jugador_id"] = mvp
    return client.post(f"{API}/partidos/{pid}/finalizar", headers=auth, json=cuerpo)


def test_sin_mvp_no_se_cierra(client, app, auth, seed):
    _listo_para_cerrar(app, client, auth, seed["p"])
    r = _cerrar(client, auth, seed["p"], None)
    assert r.status_code == 422
    assert "mvp_jugador_id" in r.get_json()["error"]["details"]


def test_mvp_de_otro_equipo_no(client, app, auth, seed):
    from app.extensions import db
    from app.models import Equipo, Jugador

    with app.app_context():
        otro = Equipo(nombre="Ajeno FC", categoria="CADETE_MASCULINO")
        db.session.add(otro)
        db.session.flush()
        j = Jugador(nombre="Intruso", numero_camiseta=1, equipo_id=otro.id)
        db.session.add(j)
        db.session.commit()
        ajeno = j.id
    _listo_para_cerrar(app, client, auth, seed["p"])
    for mvp in (ajeno, 99999, "abc"):
        assert _cerrar(client, auth, seed["p"], mvp).status_code == 422


def test_mvp_queda_en_el_acta_y_lo_ve_el_publico(client, app, auth, seed):
    pid = seed["p"]
    r = client.post(f"{API}/eventos", headers=auth, json={"partido_id": pid,
        "tipo": "GOL", "minuto": 3, "equipo_id": seed["e2"], "jugador_id": seed["j2"]})
    assert r.status_code == 201, r.get_json()
    _listo_para_cerrar(app, client, auth, pid)
    r = _cerrar(client, auth, pid, seed["j2"])
    assert r.status_code == 200, r.get_json()
    assert r.get_json()["data"]["mvp"]["nombre"] == "Luis"

    publico = client.get(f"{API}/partidos/{pid}").get_json()["data"]
    assert publico["mvp"]["jugador_id"] == seed["j2"]

    detalle = client.get(f"{API}/partidos/{pid}/detalle").get_json()["data"]
    assert detalle["mvp"]["equipo_lado"] == "visitante"
    assert detalle["mvp"]["goles"] == 1
    assert detalle["mvp"]["numero_camiseta"] == 9


def test_en_juego_el_publico_no_ve_mvp(client, seed):
    detalle = client.get(f"{API}/partidos/{seed['p']}/detalle").get_json()["data"]
    assert detalle["mvp"] is None


def test_no_se_borra_un_jugador_que_fue_mvp(client, app, auth, seed):
    _listo_para_cerrar(app, client, auth, seed["p"])
    _cerrar(client, auth, seed["p"], seed["j1"])
    r = client.delete(f"{API}/jugadores/{seed['j1']}", headers=auth)
    assert r.status_code == 409
