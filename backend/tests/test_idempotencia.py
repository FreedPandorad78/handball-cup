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


# --- Carrera: dos reintentos simultáneos del mismo envío -----------------------
#
# El chequeo de idempotencia (un SELECT) no es atómico: con mala señal el
# celular puede mandar el mismo gol dos veces y que ambas peticiones pasen ese
# SELECT antes de que cualquiera haya hecho COMMIT. La restricción única atrapa
# a la segunda. Lo que se prueba acá es que esa segunda petición responda como
# un duplicado normal y NO con un 500: la cola de la planilla reintenta los
# 5xx, así que un 500 dejaría ese envío reintentándose para siempre.


def _simular_carrera(monkeypatch, modulo, nombre_chequeo):
    """Hace que el chequeo de idempotencia falle una sola vez, como en la carrera."""
    real = getattr(modulo, nombre_chequeo)
    estado = {"primera": True}

    def falso(*args, **kwargs):
        if estado["primera"]:
            estado["primera"] = False
            return None  # la otra petición todavía no había hecho commit
        return real(*args, **kwargs)

    monkeypatch.setattr(modulo, nombre_chequeo, falso)


def test_carrera_de_dos_goles_iguales_responde_duplicado_y_no_500(
    client, auth, seed, monkeypatch
):
    from app.services import evento_service

    r1 = _gol(client, auth, seed, "gol-carrera")
    assert r1.status_code == 201

    _simular_carrera(monkeypatch, evento_service, "_evento_ya_registrado")
    r2 = _gol(client, auth, seed, "gol-carrera")

    assert r2.status_code == 201, f"esperaba 201, llegó {r2.status_code}"
    d2 = r2.get_json()["data"]
    assert d2["duplicado"] is True
    assert d2["evento"]["id"] == r1.get_json()["data"]["evento"]["id"]
    # Lo importante: el marcador no se movió.
    assert d2["partido"]["goles_local"] == 1


def test_carrera_de_tiempos_muertos_iguales_no_da_500(
    client, auth, seed, monkeypatch
):
    from app.services import tiempo_muerto_service

    payload = {
        "partido_id": seed["p"],
        "equipo_id": seed["e1"],
        "minuto": 10,
        "client_event_id": "tm-carrera",
    }
    r1 = client.post("/api/v1/tiempos-muertos", headers=auth, json=payload)
    assert r1.status_code == 201

    _simular_carrera(monkeypatch, tiempo_muerto_service, "_ya_registrado")
    r2 = client.post("/api/v1/tiempos-muertos", headers=auth, json=payload)

    assert r2.status_code == 201, f"esperaba 201, llegó {r2.status_code}"
    assert r2.get_json()["data"]["id"] == r1.get_json()["data"]["id"]
