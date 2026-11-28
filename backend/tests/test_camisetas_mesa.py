"""La mesa pone o corrige los números de camiseta desde la planilla (2026-11-28):
en balonmano el número puede cambiar, y es la mesa la que ve la camiseta en cancha."""

API = "/api/v1"


def _planillero(app, client, username="mesa1"):
    from app.extensions import db
    from app.models import Planillero

    with app.app_context():
        p = Planillero(nombre="Mesa Uno", username=username)
        p.set_password("clave-segura-1")
        db.session.add(p)
        db.session.commit()
        pid = p.id
    t = client.post(f"{API}/auth/login", json={"username": username, "password": "clave-segura-1"}).get_json()["access_token"]
    return pid, {"Authorization": f"Bearer {t}"}


def _sin_numero(app, equipo_id, nombre):
    from app.extensions import db
    from app.models import Jugador

    with app.app_context():
        j = Jugador(nombre=nombre, numero_camiseta=None, equipo_id=equipo_id)
        db.session.add(j)
        db.session.commit()
        return j.id


def test_la_mesa_pone_numeros_y_corrige(client, app, seed):
    _, mesa = _planillero(app, client)
    sn = _sin_numero(app, seed["e1"], "Bruno Lara")
    r = client.put(f"{API}/partidos/{seed['p']}/camisetas", headers=mesa,
                   json={"jugadores": [{"id": sn, "numero_camiseta": 12}, {"id": seed["j2"], "numero_camiseta": 4}]})
    assert r.status_code == 200, r.get_json()
    nums = {j["id"]: j["numero_camiseta"] for j in r.get_json()["data"]}
    assert nums[sn] == 12 and nums[seed["j2"]] == 4
    # Intercambio dentro del equipo (7 <-> 12).
    r = client.put(f"{API}/partidos/{seed['p']}/camisetas", headers=mesa,
                   json={"jugadores": [{"id": sn, "numero_camiseta": 7}, {"id": seed["j1"], "numero_camiseta": 12}]})
    assert r.status_code == 200, r.get_json()


def test_numero_repetido_en_el_equipo_no(client, app, seed):
    _, mesa = _planillero(app, client)
    sn = _sin_numero(app, seed["e1"], "Bruno Lara")
    r = client.put(f"{API}/partidos/{seed['p']}/camisetas", headers=mesa, json={"jugadores": [{"id": sn, "numero_camiseta": 7}]})
    assert r.status_code == 409 and "repetido" in r.get_json()["error"]["message"]
    # El mismo número en el OTRO equipo sí se puede.
    r = client.put(f"{API}/partidos/{seed['p']}/camisetas", headers=mesa, json={"jugadores": [{"id": seed["j2"], "numero_camiseta": 7}]})
    assert r.status_code == 200


def test_solo_jugadores_de_ese_partido_y_de_su_mesa(client, app, auth, seed):
    from app.extensions import db
    from app.models import Equipo, Jugador

    with app.app_context():
        otro = Equipo(nombre="Ajeno", categoria="CADETE_MASCULINO")
        db.session.add(otro)
        db.session.flush()
        ajeno = Jugador(nombre="Ajeno Uno", numero_camiseta=3, equipo_id=otro.id)
        db.session.add(ajeno)
        db.session.commit()
        ajeno_id = ajeno.id
    a, mesa_a = _planillero(app, client, "mesaA")
    b, mesa_b = _planillero(app, client, "mesaB")
    r = client.put(f"{API}/partidos/{seed['p']}/camisetas", headers=mesa_a, json={"jugadores": [{"id": ajeno_id, "numero_camiseta": 9}]})
    assert r.status_code == 422
    # Con mesa asignada a otros, un planillero ajeno no puede tocarlo.
    c, _ = _planillero(app, client, "mesaC")
    client.post(f"{API}/partidos/{seed['p']}/planilleros", headers=auth, json={"planilleros": [
        {"planillero_id": a, "rol": "ANOTADOR"}, {"planillero_id": b, "rol": "CRONOMETRISTA"}]})
    _, mesa_c = _planillero(app, client, "mesaD")
    r = client.put(f"{API}/partidos/{seed['p']}/camisetas", headers=mesa_c, json={"jugadores": [{"id": seed["j1"], "numero_camiseta": 30}]})
    assert r.status_code in (403, 404)


def test_con_el_acta_cerrada_no(client, app, auth, seed):
    from app.extensions import db
    from app.models import Partido

    with app.app_context():
        db.session.get(Partido, seed["p"]).estado = "FINALIZADO"
        db.session.commit()
    r = client.put(f"{API}/partidos/{seed['p']}/camisetas", headers=auth, json={"jugadores": [{"id": seed["j1"], "numero_camiseta": 30}]})
    assert r.status_code == 409
