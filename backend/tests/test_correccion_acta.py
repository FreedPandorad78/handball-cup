"""Corrección de un acta cerrada: marcador no editable + reapertura por ADMIN."""

from datetime import date, time


def _partido_finalizado(app):
    """Crea un partido FINALIZADO con 1 gol local y 2 árbitros asignados."""
    from app.extensions import db
    from app.models import Arbitro, Equipo, Evento, Jugador, Partido

    with app.app_context():
        local = Equipo(nombre="Local FC", categoria="CADETE_MASCULINO", grupo="A")
        visita = Equipo(nombre="Visita FC", categoria="CADETE_MASCULINO", grupo="A")
        db.session.add_all([local, visita])
        db.session.flush()
        j = Jugador(nombre="Goleador", numero_camiseta=10, equipo_id=local.id)
        a1, a2 = Arbitro(nombre="Arb 1"), Arbitro(nombre="Arb 2")
        db.session.add_all([j, a1, a2])
        db.session.flush()

        p = Partido(
            equipo_local_id=local.id,
            equipo_visitante_id=visita.id,
            fecha=date(2026, 8, 20),
            hora=time(10, 0),
            cancha="Central",
            categoria="CADETE_MASCULINO",
            grupo="A",
            fase="GRUPOS",
            estado="FINALIZADO",
            goles_local=1,
            goles_visitante=0,
            planillero_nombre="Planillero 1",
        )
        p.arbitros = [a1, a2]
        db.session.add(p)
        db.session.flush()
        db.session.add(
            Evento(
                partido_id=p.id,
                equipo_id=local.id,
                jugador_id=j.id,
                tipo="GOL",
                minuto=5,
            )
        )
        db.session.commit()
        return {"partido": p.id, "equipo": local.id, "jugador": j.id}


def test_no_se_puede_editar_el_marcador_a_mano(client, app, auth):
    ids = _partido_finalizado(app)
    res = client.put(
        f"/api/v1/partidos/{ids['partido']}", json={"goles_local": 99}, headers=auth
    )
    assert res.status_code == 409
    assert "no se edita directamente" in res.get_json()["error"]["message"]

    # El marcador siguió intacto.
    detalle = client.get(f"/api/v1/partidos/{ids['partido']}/detalle").get_json()["data"]
    assert detalle["marcador"]["final"]["local"] == 1


def test_reabrir_acta_permite_corregir_eventos(client, app, auth):
    ids = _partido_finalizado(app)
    pid = ids["partido"]

    # Con el acta cerrada no se puede tocar nada.
    bloqueado = client.post(
        "/api/v1/eventos",
        json={
            "partido_id": pid,
            "equipo_id": ids["equipo"],
            "jugador_id": ids["jugador"],
            "tipo": "GOL",
            "minuto": 20,
        },
        headers=auth,
    )
    assert bloqueado.status_code == 409

    # Reapertura por ADMIN, con motivo obligatorio.
    sin_motivo = client.post(f"/api/v1/partidos/{pid}/reabrir", json={}, headers=auth)
    assert sin_motivo.status_code == 422

    res = client.post(
        f"/api/v1/partidos/{pid}/reabrir",
        json={"motivo": "Gol mal asignado"},
        headers=auth,
    )
    assert res.status_code == 200
    assert res.get_json()["data"]["estado"] == "EN_CURSO"

    # Ahora sí se puede corregir.
    ok = client.post(
        "/api/v1/eventos",
        json={
            "partido_id": pid,
            "equipo_id": ids["equipo"],
            "jugador_id": ids["jugador"],
            "tipo": "GOL",
            "minuto": 20,
        },
        headers=auth,
    )
    assert ok.status_code == 201

    # El marcador se recalculó desde los eventos: 2 goles.
    acta = client.get(f"/api/v1/partidos/{pid}/acta", headers=auth).get_json()["data"]
    assert acta["partido"]["goles_local"] == 2


def test_reabrir_deja_rastro_en_observaciones(client, app, auth):
    ids = _partido_finalizado(app)
    client.post(
        f"/api/v1/partidos/{ids['partido']}/reabrir",
        json={"motivo": "Error del planillero"},
        headers=auth,
    )
    acta = client.get(
        f"/api/v1/partidos/{ids['partido']}/acta", headers=auth
    ).get_json()["data"]
    obs = acta["partido"]["observaciones"] or ""
    assert "Acta reabierta" in obs and "Error del planillero" in obs


def test_planillero_no_puede_reabrir(client, app):
    """Reabrir es potestad del organizador, no del planillero."""
    from app.extensions import db
    from app.services import planillero_service

    ids = _partido_finalizado(app)
    with app.app_context():
        planillero_service.create_planillero(
            {"nombre": "P1", "username": "p_test", "password": "clave123"}
        )
        db.session.commit()

    token = client.post(
        "/api/v1/auth/login", json={"username": "p_test", "password": "clave123"}
    ).get_json()["access_token"]

    res = client.post(
        f"/api/v1/partidos/{ids['partido']}/reabrir",
        json={"motivo": "intento"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 403


def test_no_se_puede_reabrir_un_partido_no_finalizado(client, app, auth):
    from app.extensions import db
    from app.models import Partido

    ids = _partido_finalizado(app)
    with app.app_context():
        p = db.session.get(Partido, ids["partido"])
        p.estado = "EN_CURSO"
        db.session.commit()

    res = client.post(
        f"/api/v1/partidos/{ids['partido']}/reabrir",
        json={"motivo": "x"},
        headers=auth,
    )
    assert res.status_code == 409
