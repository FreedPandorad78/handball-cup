"""La planilla relee el acta cada pocos segundos: si no cambió, el servidor
responde 304 sin cuerpo y el celular no gasta datos."""

A = "/api/v1"


def _acta(client, auth, partido_id, etag=None):
    headers = dict(auth)
    if etag:
        headers["If-None-Match"] = etag
    return client.get(f"{A}/partidos/{partido_id}/acta", headers=headers)


def test_acta_sin_cambios_responde_304(client, auth, seed):
    r = _acta(client, auth, seed["p"])
    assert r.status_code == 200
    etag = r.headers.get("ETag")
    assert etag
    # Siempre se revalida con el servidor: nunca se usa una copia sin preguntar.
    cache = r.headers.get("Cache-Control", "")
    assert "no-cache" in cache and "private" in cache

    r = _acta(client, auth, seed["p"], etag)
    assert r.status_code == 304
    assert r.data == b""


def test_un_gol_nuevo_cambia_el_etag(client, auth, seed):
    etag = _acta(client, auth, seed["p"]).headers["ETag"]

    r = client.post(
        f"{A}/eventos",
        headers=auth,
        json={
            "partido_id": seed["p"],
            "equipo_id": seed["e1"],
            "jugador_id": seed["j1"],
            "tipo": "GOL",
            "minuto": 3,
        },
    )
    assert r.status_code == 201

    r = _acta(client, auth, seed["p"], etag)
    assert r.status_code == 200
    assert r.headers["ETag"] != etag
    assert len(r.get_json()["data"]["eventos"]) == 1
