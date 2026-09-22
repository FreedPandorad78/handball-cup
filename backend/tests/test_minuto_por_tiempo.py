"""El minuto registrable depende de la mitad que se esté jugando."""

import pytest


def _evento(client, auth, seed, minuto, tipo="GOL"):
    return client.post(
        "/api/v1/eventos",
        headers=auth,
        json={
            "partido_id": seed["p"],
            "equipo_id": seed["e1"],
            "jugador_id": seed["j1"],
            "tipo": tipo,
            "minuto": minuto,
        },
    )


@pytest.fixture()
def duracion(app, seed):
    from app.extensions import db
    from app.models import Partido

    with app.app_context():
        return db.session.get(Partido, seed["p"]).duracion_tiempo


def test_en_el_primer_tiempo_el_tope_es_media_hora(client, auth, seed, duracion):
    """Un dedazo con el minuto 58 en el 1er tiempo ya no entra al acta."""
    assert _evento(client, auth, seed, duracion).status_code == 201

    r = _evento(client, auth, seed, duracion + 1)
    assert r.status_code == 422
    assert str(duracion) in r.get_json()["error"]["details"]["minuto"]


def test_el_partido_expone_el_tope_de_la_etapa(client, auth, seed, duracion):
    p = client.get(f"/api/v1/partidos/{seed['p']}", headers=auth).get_json()["data"]
    assert p["etapa"] == "PRIMER_TIEMPO"
    assert p["minuto_maximo"] == duracion

    client.post(f"/api/v1/partidos/{seed['p']}/fin-primer-tiempo", headers=auth)
    client.post(f"/api/v1/partidos/{seed['p']}/iniciar-segundo-tiempo", headers=auth)

    p = client.get(f"/api/v1/partidos/{seed['p']}", headers=auth).get_json()["data"]
    assert p["etapa"] == "SEGUNDO_TIEMPO"
    assert p["minuto_maximo"] == duracion * 2


def test_en_el_segundo_tiempo_el_tope_es_el_partido(client, auth, seed, duracion):
    client.post(f"/api/v1/partidos/{seed['p']}/fin-primer-tiempo", headers=auth)
    client.post(f"/api/v1/partidos/{seed['p']}/iniciar-segundo-tiempo", headers=auth)

    assert _evento(client, auth, seed, duracion * 2).status_code == 201
    assert _evento(client, auth, seed, duracion * 2 + 1).status_code == 422


def test_el_evento_se_etiqueta_con_la_mitad_que_le_corresponde(
    client, auth, seed, duracion
):
    r = _evento(client, auth, seed, 5)
    assert r.get_json()["data"]["evento"]["tiempo"] == "PRIMER_TIEMPO"

    client.post(f"/api/v1/partidos/{seed['p']}/fin-primer-tiempo", headers=auth)
    client.post(f"/api/v1/partidos/{seed['p']}/iniciar-segundo-tiempo", headers=auth)

    r = _evento(client, auth, seed, duracion + 5)
    assert r.get_json()["data"]["evento"]["tiempo"] == "SEGUNDO_TIEMPO"


def test_corregir_un_gol_del_primer_tiempo_lo_etiqueta_bien(
    client, auth, seed, duracion
):
    """Al reabrir un acta el partido vuelve al 2do tiempo, pero un minuto de la
    primera mitad sigue siendo del primer tiempo."""
    client.post(f"/api/v1/partidos/{seed['p']}/fin-primer-tiempo", headers=auth)
    client.post(f"/api/v1/partidos/{seed['p']}/iniciar-segundo-tiempo", headers=auth)

    r = _evento(client, auth, seed, 12)
    assert r.status_code == 201
    assert r.get_json()["data"]["evento"]["tiempo"] == "PRIMER_TIEMPO"


def test_el_tope_tambien_aplica_a_los_tiempos_muertos(client, auth, seed, duracion):
    r = client.post(
        "/api/v1/tiempos-muertos",
        headers=auth,
        json={"partido_id": seed["p"], "equipo_id": seed["e1"], "minuto": duracion + 1},
    )
    assert r.status_code == 422
