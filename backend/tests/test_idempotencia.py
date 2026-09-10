"""Idempotencia de los registros hechos desde la cancha (reintentos en 3G)."""


def _gol(client, auth, seed, client_event_id=None, minuto=5):
    payload = {
        "partido_id": seed["p"],
        "equipo_id": seed["e1"],
        "jugador_id": seed["j1"],
        "tipo": "GOL",
        "minuto": minuto,
    }
    if client_event_id:
        payload["client_event_id"] = client_event_id
    return client.post("/api/v1/eventos", headers=auth, json=payload)


def test_reintento_con_la_misma_clave_no_duplica_el_gol(client, auth, seed):
    r1 = _gol(client, auth, seed, "gol-abc-123")
    r2 = _gol(client, auth, seed, "gol-abc-123")

    assert r1.status_code == 201 and r2.status_code == 201
    d1, d2 = r1.get_json()["data"], r2.get_json()["data"]
    assert d1["evento"]["id"] == d2["evento"]["id"]
    assert d1["duplicado"] is False and d2["duplicado"] is True
    assert d2["partido"]["goles_local"] == 1


def test_claves_distintas_registran_goles_distintos(client, auth, seed):
    _gol(client, auth, seed, "gol-1")
    r = _gol(client, auth, seed, "gol-2", minuto=9)
    assert r.get_json()["data"]["partido"]["goles_local"] == 2


def test_sin_clave_el_comportamiento_no_cambia(client, auth, seed):
    _gol(client, auth, seed)
    r = _gol(client, auth, seed)
    assert r.get_json()["data"]["partido"]["goles_local"] == 2


def test_reintento_de_tiempo_muerto_no_duplica(client, auth, seed):
    payload = {
        "partido_id": seed["p"],
        "equipo_id": seed["e1"],
        "minuto": 12,
        "client_event_id": "tm-abc",
    }
    r1 = client.post("/api/v1/tiempos-muertos", headers=auth, json=payload)
    r2 = client.post("/api/v1/tiempos-muertos", headers=auth, json=payload)
    assert r1.get_json()["data"]["id"] == r2.get_json()["data"]["id"]
    assert r2.get_json()["data"]["numero"] == 1
