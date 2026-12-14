"""La mesa escribe los árbitros a mano (2026-12-14): si no le pasan la lista,
igual tiene que poder cerrar el acta."""

API = "/api/v1"


def _escribir(client, headers, seed, nombres):
    return client.post(
        f"{API}/partidos/{seed['p']}/arbitros", headers=headers, json={"nombres": nombres}
    )


def test_nombres_nuevos_se_crean_y_quedan_en_el_partido(client, auth, seed):
    r = _escribir(client, auth, seed, ["  Juan   Pérez ", "Ana Ruiz"])
    assert r.status_code == 200, r.get_json()
    assert {a["nombre"] for a in r.get_json()["data"]["arbitros"]} == {"Juan Pérez", "Ana Ruiz"}
    lista = {a["nombre"] for a in client.get(f"{API}/arbitros").get_json()["data"]}
    assert lista == {"Juan Pérez", "Ana Ruiz"}


def test_un_nombre_que_ya_existe_se_reutiliza(client, auth, seed):
    client.post(f"{API}/arbitros", headers=auth, json={"nombre": "María Gómez"})
    r = _escribir(client, auth, seed, ["maria gomez", "Luis Mora"])
    assert r.status_code == 200
    assert {a["nombre"] for a in r.get_json()["data"]["arbitros"]} == {"María Gómez", "Luis Mora"}
    assert len(client.get(f"{API}/arbitros").get_json()["data"]) == 2


def test_un_desactivado_que_se_escribe_vuelve_a_estar_activo(client, auth, seed):
    a = client.post(f"{API}/arbitros", headers=auth, json={"nombre": "Paula Henao"}).get_json()["data"]
    client.put(f"{API}/arbitros/{a['id']}", headers=auth, json={"activo": False})
    assert _escribir(client, auth, seed, ["Paula Henao", "Luis Mora"]).status_code == 200
    lista = {x["nombre"]: x for x in client.get(f"{API}/arbitros").get_json()["data"]}
    assert lista["Paula Henao"]["activo"] is True


def test_faltan_o_se_repiten(client, auth, seed):
    for malo in (["Juan Pérez"], ["Juan Pérez", "  "], ["Juan Pérez", "juan perez"], "Juan", None):
        r = _escribir(client, auth, seed, malo)
        assert r.status_code == 422, malo
        assert "nombres" in r.get_json()["error"]["details"]
    assert client.get(f"{API}/arbitros").get_json()["data"] == []


def test_cambiar_los_nombres_reemplaza_el_par(client, auth, seed):
    _escribir(client, auth, seed, ["Juan Pérez", "Ana Ruiz"])
    r = _escribir(client, auth, seed, ["Juan Pérez", "Luis Mora"])
    assert {a["nombre"] for a in r.get_json()["data"]["arbitros"]} == {"Juan Pérez", "Luis Mora"}


def test_el_planillero_los_puede_escribir(client, auth, seed):
    client.post(
        f"{API}/planilleros",
        headers=auth,
        json={"nombre": "Mesa Uno", "username": "mesa1", "password": "clave-larga-1"},
    )
    t = client.post(f"{API}/auth/login", json={"username": "mesa1", "password": "clave-larga-1"}).get_json()["access_token"]
    r = _escribir(client, {"Authorization": f"Bearer {t}"}, seed, ["Juan Pérez", "Ana Ruiz"])
    assert r.status_code == 200, r.get_json()
