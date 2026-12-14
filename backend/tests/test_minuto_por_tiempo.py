"""El minuto ya no tiene tope por duración (los partidos se alargan o se
recortan) y la mitad del evento sale de la etapa en que se tocó."""

import pytest


def _evento(client, auth, seed, minuto, tipo="GOL", **extra):
    return client.post(
        "/api/v1/eventos",
        headers=auth,
        json={
            "partido_id": seed["p"],
            "equipo_id": seed["e1"],
            "jugador_id": seed["j1"],
            "tipo": tipo,
            "minuto": minuto,
            **extra,
        },
    )


def _segundo_tiempo(client, auth, seed):
    client.post(f"/api/v1/partidos/{seed['p']}/fin-primer-tiempo", headers=auth)
    client.post(f"/api/v1/partidos/{seed['p']}/iniciar-segundo-tiempo", headers=auth)


@pytest.fixture()
def duracion(app, seed):
    from app.extensions import db
    from app.models import Partido

    with app.app_context():
        return db.session.get(Partido, seed["p"]).duracion_tiempo


def test_el_primer_tiempo_puede_pasar_de_la_duracion(client, auth, seed, duracion):
    """Si el 1er tiempo se alarga, su gol del minuto «duración + 3» entra."""
    r = _evento(client, auth, seed, duracion + 3)
    assert r.status_code == 201
    assert r.get_json()["data"]["evento"]["tiempo"] == "PRIMER_TIEMPO"


def test_el_tope_solo_ataja_dedazos(client, auth, seed):
    assert _evento(client, auth, seed, 99).status_code == 201
    r = _evento(client, auth, seed, 100)
    assert r.status_code == 422
    assert "99" in r.get_json()["error"]["details"]["minuto"]


def test_el_partido_expone_el_mismo_tope_en_las_dos_mitades(client, auth, seed):
    p = client.get(f"/api/v1/partidos/{seed['p']}", headers=auth).get_json()["data"]
    assert (p["etapa"], p["minuto_maximo"]) == ("PRIMER_TIEMPO", 99)
    _segundo_tiempo(client, auth, seed)
    p = client.get(f"/api/v1/partidos/{seed['p']}", headers=auth).get_json()["data"]
    assert (p["etapa"], p["minuto_maximo"]) == ("SEGUNDO_TIEMPO", 99)


def test_el_segundo_tiempo_puede_pasar_del_doble(client, auth, seed, duracion):
    _segundo_tiempo(client, auth, seed)
    r = _evento(client, auth, seed, duracion * 2 + 5)
    assert r.status_code == 201
    assert r.get_json()["data"]["evento"]["tiempo"] == "SEGUNDO_TIEMPO"


def test_tiempo_recortado_la_mitad_la_dice_la_planilla(client, auth, seed, duracion):
    """Con tiempos recortados (15 de 20), el minuto 17 del 2do tiempo es menor
    que la duración: antes quedaba rotulado en el 1ro."""
    _segundo_tiempo(client, auth, seed)
    r = _evento(client, auth, seed, duracion - 3, tiempo="SEGUNDO_TIEMPO")
    assert r.status_code == 201
    assert r.get_json()["data"]["evento"]["tiempo"] == "SEGUNDO_TIEMPO"


def test_registro_atrasado_del_primer_tiempo_queda_en_su_mitad(client, auth, seed, duracion):
    """Un gol del 1er tiempo alargado que llega desde la cola ya en el 2do."""
    _segundo_tiempo(client, auth, seed)
    r = _evento(client, auth, seed, duracion + 2, tiempo="PRIMER_TIEMPO")
    assert r.status_code == 201
    assert r.get_json()["data"]["evento"]["tiempo"] == "PRIMER_TIEMPO"


def test_tiempo_invalido_se_rechaza(client, auth, seed):
    r = _evento(client, auth, seed, 5, tiempo="TERCER_TIEMPO")
    assert r.status_code == 422
    assert "tiempo" in r.get_json()["error"]["details"]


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


def test_tiempos_muertos_sin_tope_por_duracion(client, auth, seed, duracion):
    def tm(minuto):
        return client.post(
            "/api/v1/tiempos-muertos",
            headers=auth,
            json={"partido_id": seed["p"], "equipo_id": seed["e1"], "minuto": minuto},
        )

    assert tm(duracion + 1).status_code == 201
    assert tm(100).status_code == 422


def _partido(client, auth, seed):
    return client.get(f"/api/v1/partidos/{seed['p']}", headers=auth).get_json()["data"]


def test_en_el_segundo_tiempo_se_puede_elegir_cualquier_minuto(
    client, auth, seed, duracion
):
    """Si el 1er tiempo se recortó, el 2do empieza antes de `duracion`: la
    planilla no debe impedir esos minutos."""
    assert _partido(client, auth, seed)["minuto_minimo"] == 0
    client.post(f"/api/v1/partidos/{seed['p']}/fin-primer-tiempo", headers=auth)
    assert _partido(client, auth, seed)["minuto_minimo"] == 0  # descanso
    client.post(f"/api/v1/partidos/{seed['p']}/iniciar-segundo-tiempo", headers=auth)
    p = _partido(client, auth, seed)
    assert (p["minuto_minimo"], p["minuto_maximo"]) == (0, 99)

    # El backend igual acepta un gol del 1er tiempo que llega tarde desde la
    # cola sin señal, y lo deja en su mitad.
    r = _evento(client, auth, seed, 3)
    assert r.status_code == 201
    assert r.get_json()["data"]["evento"]["tiempo"] == "PRIMER_TIEMPO"


def test_con_el_acta_reabierta_se_puede_corregir_el_primer_tiempo(
    client, auth, seed, duracion, app
):
    from app.extensions import db
    from app.models import Partido

    client.post(f"/api/v1/partidos/{seed['p']}/fin-primer-tiempo", headers=auth)
    client.post(f"/api/v1/partidos/{seed['p']}/iniciar-segundo-tiempo", headers=auth)
    with app.app_context():
        db.session.get(Partido, seed["p"]).estado = "FINALIZADO"
        db.session.commit()
    r = client.post(
        f"/api/v1/partidos/{seed['p']}/reabrir", headers=auth, json={"motivo": "Gol mal cargado"}
    )
    assert r.status_code == 200, r.get_json()
    p = _partido(client, auth, seed)
    assert p["etapa"] == "SEGUNDO_TIEMPO"
    assert p["minuto_minimo"] == 0
