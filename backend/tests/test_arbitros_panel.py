"""Árbitros editables desde el panel (2026-11-28). Antes la lista estaba fija en
el código y solo se cargaba con `flask seed-arbitros`."""

API = "/api/v1"


def _crear(client, auth, nombre):
    return client.post(f"{API}/arbitros", headers=auth, json={"nombre": nombre})


def test_crear_renombrar_y_listar(client, auth):
    r = _crear(client, auth, "  Juan   Pérez ")
    assert r.status_code == 201, r.get_json()
    a = r.get_json()["data"]
    assert a["nombre"] == "Juan Pérez" and a["activo"] is True and a["partidos"] == 0
    r = client.put(f"{API}/arbitros/{a['id']}", headers=auth, json={"nombre": "Juan Carlos Pérez"})
    assert r.status_code == 200 and r.get_json()["data"]["nombre"] == "Juan Carlos Pérez"
    lista = client.get(f"{API}/arbitros").get_json()["data"]
    assert [x["nombre"] for x in lista] == ["Juan Carlos Pérez"]


def test_nombres_repetidos_o_vacios_no(client, auth):
    _crear(client, auth, "María Gómez")
    r = _crear(client, auth, "maria gomez")  # mismo, sin tildes ni mayúsculas
    assert r.status_code == 409 and "Ya hay un árbitro" in r.get_json()["error"]["message"]
    assert _crear(client, auth, "  ").status_code == 422
    assert _crear(client, auth, "x" * 151).status_code == 422


def test_con_partidos_no_se_borra_se_desactiva(client, auth, seed):
    a = _crear(client, auth, "Ana Ruiz").get_json()["data"]
    b = _crear(client, auth, "Luis Mora").get_json()["data"]
    c = _crear(client, auth, "Sin Partidos").get_json()["data"]
    r = client.post(f"{API}/partidos/{seed['p']}/arbitros", headers=auth, json={"arbitro_ids": [a["id"], b["id"]]})
    assert r.status_code == 200, r.get_json()

    r = client.delete(f"{API}/arbitros/{a['id']}", headers=auth)
    assert r.status_code == 409 and "Desactívalo" in r.get_json()["error"]["message"]
    assert client.delete(f"{API}/arbitros/{c['id']}", headers=auth).status_code == 200

    r = client.put(f"{API}/arbitros/{a['id']}", headers=auth, json={"activo": False})
    assert r.status_code == 200 and r.get_json()["data"]["activo"] is False
    lista = {x["nombre"]: x for x in client.get(f"{API}/arbitros").get_json()["data"]}
    assert lista["Ana Ruiz"]["partidos"] == 1 and lista["Ana Ruiz"]["activo"] is False
    # Sigue en el acta donde pitó.
    partido = client.get(f"{API}/partidos/{seed['p']}", headers=auth).get_json()["data"]
    assert {x["nombre"] for x in partido["arbitros"]} == {"Ana Ruiz", "Luis Mora"}


def test_un_desactivado_no_se_asigna_de_nuevo_pero_se_respeta_donde_estaba(client, auth, seed):
    a = _crear(client, auth, "Ana Ruiz").get_json()["data"]
    b = _crear(client, auth, "Luis Mora").get_json()["data"]
    c = _crear(client, auth, "Paula Henao").get_json()["data"]
    client.post(f"{API}/partidos/{seed['p']}/arbitros", headers=auth, json={"arbitro_ids": [a["id"], b["id"]]})
    client.put(f"{API}/arbitros/{a['id']}", headers=auth, json={"activo": False})
    # Volver a guardar el mismo par: se respeta.
    r = client.post(f"{API}/partidos/{seed['p']}/arbitros", headers=auth, json={"arbitro_ids": [a["id"], b["id"]]})
    assert r.status_code == 200
    # Ponerlo en un partido donde no estaba: no.
    client.post(f"{API}/partidos/{seed['p']}/arbitros", headers=auth, json={"arbitro_ids": [b["id"], c["id"]]})
    r = client.post(f"{API}/partidos/{seed['p']}/arbitros", headers=auth, json={"arbitro_ids": [a["id"], c["id"]]})
    assert r.status_code == 422 and "desactivado" in r.get_json()["error"]["details"]["arbitro_ids"]


def test_solo_la_gestion_los_edita(client, auth):
    client.post(f"{API}/usuarios", headers=auth, json={"nombre": "Ana Datos", "username": "estad", "password": "clave-segura-1", "rol": "ESTADISTICAS"})
    t = client.post(f"{API}/auth/login", json={"username": "estad", "password": "clave-segura-1"}).get_json()["access_token"]
    assert _crear(client, {"Authorization": f"Bearer {t}"}, "Juan Pérez").status_code == 403
    assert _crear(client, {}, "Juan Pérez").status_code == 401
