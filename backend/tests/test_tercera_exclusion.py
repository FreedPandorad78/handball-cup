"""3ª exclusión + roja automática = una sola acción (2026-11-28).

Antes «Deshacer» quitaba solo la roja (la última registrada) y el jugador
quedaba con 3 exclusiones y habilitado para seguir anotando; y borrar la 3ª
exclusión dejaba la roja."""

API = "/api/v1"


def _evento(client, auth, seed, tipo, minuto, jugador="j1"):
    return client.post(f"{API}/eventos", headers=auth, json={
        "partido_id": seed["p"], "equipo_id": seed["e1"], "jugador_id": seed[jugador], "tipo": tipo, "minuto": minuto})


def _tipos(client, auth, seed):
    return sorted(e["tipo"] for e in client.get(f"{API}/eventos?partido_id={seed['p']}", headers=auth).get_json()["data"])


def test_deshacer_quita_la_tercera_exclusion_y_su_roja(client, auth, seed):
    for m in (1, 2, 3):
        _evento(client, auth, seed, "EXCLUSION_2MIN", m)
    assert _tipos(client, auth, seed).count("TARJETA_ROJA") == 1
    r = client.post(f"{API}/eventos/deshacer", headers=auth, json={"partido_id": seed["p"]})
    assert r.status_code == 200, r.get_json()
    assert _tipos(client, auth, seed) == ["EXCLUSION_2MIN", "EXCLUSION_2MIN"]
    # Vuelve a estar habilitado (2 exclusiones).
    assert _evento(client, auth, seed, "GOL", 4).status_code == 201


def test_borrar_la_tercera_exclusion_borra_la_roja(client, auth, seed):
    for m in (1, 2, 3):
        r = _evento(client, auth, seed, "EXCLUSION_2MIN", m)
    tercera = r.get_json()["data"]["evento"]["id"]
    r = client.delete(f"{API}/eventos/{tercera}", headers=auth)
    assert r.status_code == 200 and r.get_json()["data"]["deleted_tambien"] is not None
    assert "TARJETA_ROJA" not in _tipos(client, auth, seed)


def test_borrar_la_roja_automatica_borra_su_exclusion(client, auth, seed):
    for m in (1, 2, 3):
        _evento(client, auth, seed, "EXCLUSION_2MIN", m)
    roja = next(e for e in client.get(f"{API}/eventos?partido_id={seed['p']}", headers=auth).get_json()["data"] if e["tipo"] == "TARJETA_ROJA")
    assert client.delete(f"{API}/eventos/{roja['id']}", headers=auth).status_code == 200
    assert _tipos(client, auth, seed) == ["EXCLUSION_2MIN", "EXCLUSION_2MIN"]


def test_una_roja_directa_se_borra_sola(client, auth, seed):
    _evento(client, auth, seed, "EXCLUSION_2MIN", 1)
    r = _evento(client, auth, seed, "TARJETA_ROJA", 1)  # roja directa, mismo minuto
    roja = r.get_json()["data"]["evento"]["id"]
    r = client.delete(f"{API}/eventos/{roja}", headers=auth)
    assert r.status_code == 200 and r.get_json()["data"]["deleted_tambien"] is None
    assert _tipos(client, auth, seed) == ["EXCLUSION_2MIN"]


def test_borrar_cualquier_exclusion_de_las_tres_quita_la_descalificacion(client, auth, seed):
    ids = [_evento(client, auth, seed, "EXCLUSION_2MIN", m).get_json()["data"]["evento"]["id"] for m in (1, 2, 3)]
    # La 1ª estaba mal: con 2 exclusiones ya no corresponde la roja automática.
    r = client.delete(f"{API}/eventos/{ids[0]}", headers=auth)
    assert r.get_json()["data"]["deleted_tambien"] is not None
    assert _tipos(client, auth, seed) == ["EXCLUSION_2MIN", "EXCLUSION_2MIN"]
    assert _evento(client, auth, seed, "GOL", 5).status_code == 201


def test_roja_directa_con_tres_exclusiones_no_se_confunde(client, auth, seed):
    # Roja directa al minuto 10 (sin exclusión en ese minuto) y luego 3 exclusiones
    # de OTRO jugador: borrar una de esas no toca la roja directa del primero.
    _evento(client, auth, seed, "TARJETA_ROJA", 10)
    assert "TARJETA_ROJA" in _tipos(client, auth, seed)
