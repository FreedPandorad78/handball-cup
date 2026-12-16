"""Estadísticas verifica las actas contra la planilla física y, si no
coinciden, las corrige (2026-12-15)."""

from tests.conftest import mvp_para

API = "/api/v1"
CLAVE = "clave-segura-1"


def _estadisticas(client, auth, username="estad"):
    client.post(f"{API}/usuarios", headers=auth, json={
        "nombre": "Ana Datos", "username": username, "password": CLAVE, "rol": "ESTADISTICAS"})
    t = client.post(f"{API}/auth/login", json={"username": username, "password": CLAVE}).get_json()["access_token"]
    return {"Authorization": f"Bearer {t}"}


def _gol(client, h, seed, minuto=3):
    return client.post(f"{API}/eventos", headers=h, json={"partido_id": seed["p"],
        "tipo": "GOL", "minuto": minuto, "equipo_id": seed["e1"], "jugador_id": seed["j1"]})


def _cerrar(app, client, h, seed):
    from app.extensions import db
    from app.models import Arbitro

    with app.app_context():
        a, b = Arbitro(nombre="Arb Uno"), Arbitro(nombre="Arb Dos")
        db.session.add_all([a, b])
        db.session.commit()
        ids = [a.id, b.id]
    client.post(f"{API}/partidos/{seed['p']}/arbitros", headers=h, json={"arbitro_ids": ids})
    r = client.post(f"{API}/partidos/{seed['p']}/finalizar", headers=h, json={
        "planillero_nombre": "Marta", "mvp_jugador_id": mvp_para(app, seed["p"])})
    assert r.status_code == 200, r.get_json()


def test_no_toca_un_partido_en_juego(client, auth, seed):
    h = _estadisticas(client, auth)
    r = _gol(client, h, seed)
    assert r.status_code == 403
    assert "reabierta" in r.get_json()["error"]["message"]
    assert client.get(f"{API}/partidos/{seed['p']}/acta", headers=h).status_code == 403
    assert client.post(f"{API}/partidos/{seed['p']}/verificacion", headers=h,
                       json={"estado": "VERIFICADA"}).status_code == 409
    # En la lista de verificación no aparece lo que se está jugando.
    assert client.get(f"{API}/partidos/verificacion", headers=h).get_json()["data"] == []


def test_verifica_y_marca_diferencias(client, app, auth, seed):
    _gol(client, auth, seed)
    _cerrar(app, client, auth, seed)
    h = _estadisticas(client, auth)

    lista = client.get(f"{API}/partidos/verificacion", headers=h).get_json()["data"]
    assert [p["id"] for p in lista] == [seed["p"]]
    assert lista[0]["verificacion"]["estado"] == "PENDIENTE"
    assert lista[0]["goles_local"] == 1

    r = client.post(f"{API}/partidos/{seed['p']}/verificacion", headers=h, json={"estado": "CON_DIFERENCIAS"})
    assert r.status_code == 422  # sin nota no
    r = client.post(f"{API}/partidos/{seed['p']}/verificacion", headers=h,
                    json={"estado": "CON_DIFERENCIAS", "nota": "  El gol del 3' fue del #9  "})
    assert r.status_code == 200
    v = r.get_json()["data"]["verificacion"]
    assert (v["estado"], v["nota"], v["por"]) == ("CON_DIFERENCIAS", "El gol del 3' fue del #9", "estad")

    r = client.post(f"{API}/partidos/{seed['p']}/verificacion", headers=h, json={"estado": "VERIFICADA"})
    assert r.get_json()["data"]["verificacion"]["estado"] == "VERIFICADA"
    assert client.post(f"{API}/partidos/{seed['p']}/verificacion", headers=h,
                       json={"estado": "OTRA"}).status_code == 422
    # El público no ve nada de esto.
    publico = client.get(f"{API}/partidos/{seed['p']}").get_json()["data"]
    assert "verificacion" not in publico


def test_reabre_corrige_y_vuelve_a_cerrar(client, app, auth, seed):
    _gol(client, auth, seed)
    _cerrar(app, client, auth, seed)
    h = _estadisticas(client, auth)
    client.post(f"{API}/partidos/{seed['p']}/verificacion", headers=h, json={"estado": "VERIFICADA"})

    assert client.post(f"{API}/partidos/{seed['p']}/reabrir", headers=h, json={}).status_code == 422
    r = client.post(f"{API}/partidos/{seed['p']}/reabrir", headers=h, json={"motivo": "Faltaba un gol"})
    assert r.status_code == 200, r.get_json()
    d = r.get_json()["data"]
    assert d["estado"] == "EN_CURSO"
    assert "por estad (Estadísticas)" in d["observaciones"]
    assert d["verificacion"]["estado"] == "PENDIENTE"  # lo verificado ya no vale

    # Ahora sí puede leer y corregir.
    assert client.get(f"{API}/partidos/{seed['p']}/acta?incluir_eliminados=1", headers=h).status_code == 200
    r = _gol(client, h, seed, minuto=20)
    assert r.status_code == 201, r.get_json()
    eid = r.get_json()["data"]["evento"]["id"]
    assert client.delete(f"{API}/eventos/{eid}", headers=h).status_code == 200
    assert _gol(client, h, seed, minuto=21).status_code == 201
    lista = client.get(f"{API}/partidos/verificacion", headers=h).get_json()["data"]
    assert lista[0]["acta_reabierta"] is True and lista[0]["estado"] == "EN_CURSO"

    r = client.post(f"{API}/partidos/{seed['p']}/finalizar", headers=h, json={
        "planillero_nombre": "Marta", "mvp_jugador_id": seed["j1"]})
    assert r.status_code == 200, r.get_json()
    assert r.get_json()["data"]["goles_local"] == 2
    # Cerrada otra vez: ya no la puede tocar sin reabrir.
    assert _gol(client, h, seed, minuto=25).status_code == 403


def test_estadisticas_no_gestiona_ni_borra_partidos(client, auth, seed):
    h = _estadisticas(client, auth)
    assert client.delete(f"{API}/partidos/{seed['p']}", headers=h).status_code == 403
    assert client.put(f"{API}/partidos/{seed['p']}", headers=h, json={"cancha": "X"}).status_code == 403
    assert client.post(f"{API}/partidos/{seed['p']}/iniciar", headers=h).status_code == 403


def test_el_organizador_sigue_sin_reabrir(client, auth, seed):
    client.post(f"{API}/usuarios", headers=auth, json={
        "nombre": "Org", "username": "org1", "password": CLAVE, "rol": "ORGANIZADOR"})
    t = client.post(f"{API}/auth/login", json={"username": "org1", "password": CLAVE}).get_json()["access_token"]
    r = client.post(f"{API}/partidos/{seed['p']}/reabrir", headers={"Authorization": f"Bearer {t}"},
                    json={"motivo": "x"})
    assert r.status_code == 403


def test_al_corregir_firman_los_que_cerraron(client, app, auth, seed):
    """Sin mesa: se conserva el nombre de quien cerró. Con mesa: firma la mesa."""
    _cerrar(app, client, auth, seed)  # cerró «Marta»
    h = _estadisticas(client, auth)
    client.post(f"{API}/partidos/{seed['p']}/reabrir", headers=h, json={"motivo": "Revisión"})
    r = client.post(f"{API}/partidos/{seed['p']}/finalizar", headers=h, json={"mvp_jugador_id": seed["j1"]})
    assert r.status_code == 200, r.get_json()
    assert r.get_json()["data"]["planillero_nombre"] == "Marta"

    # Con mesa asignada firma la mesa, aunque corrija Estadísticas.
    from app.extensions import db
    from app.models import PartidoPlanillero, Planillero

    with app.app_context():
        a = Planillero(nombre="Melissa", username="melissa")
        b = Planillero(nombre="Emanuel", username="emanuel")
        a.set_password(CLAVE)
        b.set_password(CLAVE)
        db.session.add_all([a, b])
        db.session.flush()
        db.session.add_all([
            PartidoPlanillero(partido_id=seed["p"], planillero_id=a.id, rol="ANOTADOR"),
            PartidoPlanillero(partido_id=seed["p"], planillero_id=b.id, rol="CRONOMETRISTA"),
        ])
        db.session.commit()
    client.post(f"{API}/partidos/{seed['p']}/reabrir", headers=h, json={"motivo": "Otra revisión"})
    r = client.post(f"{API}/partidos/{seed['p']}/finalizar", headers=h, json={"mvp_jugador_id": seed["j1"]})
    assert r.get_json()["data"]["planillero_nombre"] == "Melissa y Emanuel"


def test_quitar_un_tiempo_muerto_anotado_por_error(client, app, auth, seed):
    from app.extensions import db
    from app.models import Partido

    with app.app_context():
        db.session.get(Partido, seed["p"]).fase = "SEMIFINAL"  # 3 por partido
        db.session.commit()
    ids = []
    for minuto in (3, 6, 9):
        r = client.post(f"{API}/tiempos-muertos", headers=auth,
                        json={"partido_id": seed["p"], "equipo_id": seed["e1"], "minuto": minuto})
        ids.append(r.get_json()["data"]["id"])
    h = _estadisticas(client, auth)
    # En juego, Estadísticas no lo toca.
    assert client.delete(f"{API}/tiempos-muertos/{ids[0]}", headers=h).status_code == 403
    # La mesa sí, y los que quedan se renumeran.
    assert client.delete(f"{API}/tiempos-muertos/{ids[0]}", headers=auth).status_code == 200
    acta = client.get(f"{API}/partidos/{seed['p']}/acta", headers=auth).get_json()["data"]
    assert sorted((t["minuto"], t["numero"]) for t in acta["tiempos_muertos"]) == [(6, 1), (9, 2)]
    assert client.delete(f"{API}/tiempos-muertos/999999", headers=auth).status_code == 404

    # Cerrada no; reabierta, Estadísticas sí. (De vuelta a grupos para cerrar
    # el 0-0 sin serie de 7 m.)
    with app.app_context():
        db.session.get(Partido, seed["p"]).fase = "GRUPOS"
        db.session.commit()
    _cerrar(app, client, auth, seed)
    assert client.delete(f"{API}/tiempos-muertos/{ids[1]}", headers=auth).status_code == 409
    client.post(f"{API}/partidos/{seed['p']}/reabrir", headers=h, json={"motivo": "Sobra un tiempo muerto"})
    assert client.delete(f"{API}/tiempos-muertos/{ids[1]}", headers=h).status_code == 200
