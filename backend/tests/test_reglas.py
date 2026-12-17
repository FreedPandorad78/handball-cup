"""Tests de reglas críticas: visibilidad pública por estado y disciplina."""


def _finalizar_directo(app, partido_id):
    from app.extensions import db
    from app.models import Partido

    with app.app_context():
        p = db.session.get(Partido, partido_id)
        p.estado = "FINALIZADO"
        db.session.commit()


# --- Visibilidad pública por estado --------------------------------------

def test_publico_ve_marcador_en_curso(client, seed, auth):
    # Registrar un gol (admin) en el partido EN_CURSO.
    client.post(
        "/api/v1/eventos",
        headers=auth,
        json={
            "partido_id": seed["p"],
            "equipo_id": seed["e1"],
            "jugador_id": seed["j1"],
            "tipo": "GOL",
            "minuto": 5,
        },
    )
    # El público sigue el partido en vivo: marcador y minuto a minuto. El MVP
    # y las observaciones de la mesa esperan al cierre del acta.
    d = client.get(f"/api/v1/partidos/{seed['p']}/detalle").get_json()["data"]
    assert d["disponible"] is True
    assert d["marcador"]["final"]["local"] == 1
    assert len(d["timeline"]) == 1
    assert d["mvp"] is None
    assert d["metadata"] is None


def test_publico_no_ve_marcador_programado(client, seed, app):
    from app.extensions import db
    from app.models import Partido

    with app.app_context():
        db.session.get(Partido, seed["p"]).estado = "PROGRAMADO"
        db.session.commit()
    d = client.get(f"/api/v1/partidos/{seed['p']}").get_json()["data"]
    assert d["marcador_visible"] is False
    assert d["goles_local"] is None


def test_publico_ve_todo_finalizado(client, seed, auth, app):
    client.post(
        "/api/v1/eventos",
        headers=auth,
        json={
            "partido_id": seed["p"],
            "equipo_id": seed["e1"],
            "jugador_id": seed["j1"],
            "tipo": "GOL",
            "minuto": 5,
        },
    )
    _finalizar_directo(app, seed["p"])

    d = client.get(f"/api/v1/partidos/{seed['p']}/detalle").get_json()["data"]
    assert d["disponible"] is True
    assert d["marcador"]["visible"] is True
    assert d["marcador"]["final"]["local"] == 1
    assert len(d["timeline"]) == 1
    assert d["totales"]["local"]["goles"] == 1


def test_admin_ve_en_curso(client, seed, auth):
    # Un admin (con token) sí ve el detalle aunque no esté finalizado.
    d = client.get(
        f"/api/v1/partidos/{seed['p']}/detalle", headers=auth
    ).get_json()["data"]
    assert d["disponible"] is True
    assert d["marcador"]["visible"] is True


# --- Validación disciplinaria --------------------------------------------

def test_descalificado_no_anota(client, seed, auth):
    # Roja directa al jugador 1...
    r = client.post(
        "/api/v1/eventos",
        headers=auth,
        json={
            "partido_id": seed["p"],
            "equipo_id": seed["e1"],
            "jugador_id": seed["j1"],
            "tipo": "TARJETA_ROJA",
            "minuto": 10,
        },
    )
    assert r.status_code == 201
    # ...luego intenta anotar gol => 409.
    r2 = client.post(
        "/api/v1/eventos",
        headers=auth,
        json={
            "partido_id": seed["p"],
            "equipo_id": seed["e1"],
            "jugador_id": seed["j1"],
            "tipo": "GOL",
            "minuto": 12,
        },
    )
    assert r2.status_code == 409
    assert "descalificado" in r2.get_json()["error"]["message"].lower()


def test_max_una_amonestacion(client, seed, auth):
    base = {
        "partido_id": seed["p"],
        "equipo_id": seed["e1"],
        "jugador_id": seed["j1"],
        "tipo": "TARJETA_AMARILLA",
    }
    assert client.post("/api/v1/eventos", headers=auth, json={**base, "minuto": 3}).status_code == 201
    r = client.post("/api/v1/eventos", headers=auth, json={**base, "minuto": 8})
    assert r.status_code == 409


def test_timeline_publico_pone_el_segundo_tiempo_despues(client, seed, auth, app):
    """La mesa a veces anota el 2do tiempo desde el minuto 1: igual va después."""
    from app.extensions import db
    from app.models import Evento

    for minuto in (15, 1):
        client.post(
            "/api/v1/eventos",
            headers=auth,
            json={
                "partido_id": seed["p"],
                "equipo_id": seed["e1"],
                "jugador_id": seed["j1"],
                "tipo": "GOL",
                "minuto": minuto,
            },
        )
    with app.app_context():
        for e in Evento.query.filter_by(partido_id=seed["p"]).all():
            e.tiempo = "SEGUNDO_TIEMPO" if e.minuto == 1 else "PRIMER_TIEMPO"
        db.session.commit()
    _finalizar_directo(app, seed["p"])

    d = client.get(f"/api/v1/partidos/{seed['p']}/detalle").get_json()["data"]
    assert [(e["minuto"], e["tiempo"]) for e in d["timeline"]] == [
        (15, "PRIMER_TIEMPO"),
        (1, "SEGUNDO_TIEMPO"),
    ]
