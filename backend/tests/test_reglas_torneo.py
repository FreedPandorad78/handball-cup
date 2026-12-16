"""Reglas del torneo decididas antes de producción.

1. La tabla de posiciones cuenta solo la fase de grupos.
2. El token de planillero no da acceso de admin a lo público: no ve marcadores
   en vivo ni actividades ocultas, salvo el marcador de los partidos de su mesa.
"""

from datetime import date, time

import pytest

A = "/api/v1"


# --- 1. Posiciones: solo fase de grupos ----------------------------------


def _equipos(app):
    from app.extensions import db
    from app.models import Equipo

    with app.app_context():
        a = Equipo(nombre="Alfa", categoria="CADETE_MASCULINO", grupo="A")
        b = Equipo(nombre="Bravo", categoria="CADETE_MASCULINO", grupo="A")
        db.session.add_all([a, b])
        db.session.commit()
        return a.id, b.id


def _finalizado(app, local, visita, gl, gv, fase, grupo="A"):
    from app.extensions import db
    from app.models import Partido

    with app.app_context():
        p = Partido(
            equipo_local_id=local,
            equipo_visitante_id=visita,
            fecha=date(2026, 12, 5),
            hora=time(10, 0),
            cancha="Central",
            categoria="CADETE_MASCULINO",
            grupo=grupo,
            fase=fase,
            estado="FINALIZADO",
            goles_local=gl,
            goles_visitante=gv,
        )
        db.session.add(p)
        db.session.commit()


def _tabla(client):
    filas = client.get(
        f"{A}/estadisticas/posiciones?categoria=CADETE_MASCULINO"
    ).get_json()["data"]
    return {f["nombre_equipo"]: f for f in filas}


@pytest.mark.parametrize(
    "fase",
    ["GRUPOS", "Fase de grupos", "Clasificación", "clasificacion", " grupo ", None],
)
def test_posiciones_cuenta_la_fase_de_grupos(client, app, fase):
    a, b = _equipos(app)
    _finalizado(app, a, b, 3, 1, fase)
    tabla = _tabla(client)
    assert tabla["Alfa"]["pj"] == 1
    assert tabla["Alfa"]["pts"] == 2
    assert tabla["Bravo"]["pj"] == 1


@pytest.mark.parametrize(
    "fase", ["SEMIFINAL", "Final", "CUARTOS", "Tercer puesto", "OCTAVOS", "QUINTO_PUESTO"]
)
def test_posiciones_ignora_las_fases_finales(client, app, fase):
    a, b = _equipos(app)
    _finalizado(app, a, b, 3, 1, "GRUPOS")
    _finalizado(app, a, b, 0, 5, fase, grupo=None)
    tabla = _tabla(client)
    # Solo cuenta el partido de grupos: el de eliminación no suma nada.
    assert tabla["Alfa"]["pj"] == 1
    assert tabla["Alfa"]["pts"] == 2
    assert tabla["Alfa"]["gc"] == 1
    assert tabla["Bravo"]["pj"] == 1
    assert tabla["Bravo"]["pts"] == 0


def test_goleadores_si_cuenta_todas_las_fases(client, app, seed):
    """El ranking de goleadores es de todo el torneo, no solo de grupos."""
    from app.extensions import db
    from app.models import Evento, Partido

    with app.app_context():
        p = db.session.get(Partido, seed["p"])
        p.fase = "FINAL"
        p.estado = "FINALIZADO"
        p.goles_local, p.goles_visitante = 1, 0
        db.session.add(
            Evento(
                partido_id=p.id,
                equipo_id=seed["e1"],
                jugador_id=seed["j1"],
                tipo="GOL",
                minuto=3,
                tiempo="1T",
            )
        )
        db.session.commit()
    goleadores = client.get(f"{A}/estadisticas/goleadores").get_json()["data"]
    assert [g["jugador_id"] for g in goleadores] == [seed["j1"]]
    assert goleadores[0]["goles"] == 1


# --- 2. El planillero no es admin en lo público --------------------------


def _planillero(client, auth, username):
    r = client.post(
        f"{A}/planilleros",
        headers=auth,
        json={"nombre": username, "username": username, "password": "clave-larga-1"},
    )
    pid = r.get_json()["data"]["id"]
    t = client.post(
        f"{A}/auth/login", json={"username": username, "password": "clave-larga-1"}
    ).get_json()["access_token"]
    return pid, {"Authorization": f"Bearer {t}"}


def _con_goles(app, partido_id):
    from app.extensions import db
    from app.models import Partido

    with app.app_context():
        p = db.session.get(Partido, partido_id)
        p.goles_local = 4
        p.goles_visitante = 2
        db.session.commit()


def _asignar(client, auth, partido_id, anotador_id, cronometrista_id):
    r = client.post(
        f"{A}/partidos/{partido_id}/planilleros",
        headers=auth,
        json={
            "planilleros": [
                {"planillero_id": anotador_id, "rol": "ANOTADOR"},
                {"planillero_id": cronometrista_id, "rol": "CRONOMETRISTA"},
            ]
        },
    )
    assert r.status_code in (200, 201), r.get_json()


def _otro_partido_en_curso(app, seed):
    from app.extensions import db
    from app.models import Partido

    with app.app_context():
        p = Partido(
            equipo_local_id=seed["e2"],
            equipo_visitante_id=seed["e1"],
            fecha=date(2026, 8, 2),
            hora=time(16, 0),
            cancha="Auxiliar",
            categoria="CADETE_MASCULINO",
            fase="GRUPOS",
            estado="EN_CURSO",
            goles_local=7,
            goles_visitante=7,
        )
        db.session.add(p)
        db.session.commit()
        return p.id


def test_planillero_no_ve_marcador_en_vivo_de_otros_partidos(client, app, auth, seed):
    pid, plan = _planillero(client, auth, "ana")
    pid_luis, _ = _planillero(client, auth, "luis")
    _asignar(client, auth, seed["p"], pid, pid_luis)
    otro = _otro_partido_en_curso(app, seed)
    # El otro partido tiene la mesa de otros dos planilleros: no es de Ana.
    pid_beto, _ = _planillero(client, auth, "beto")
    pid_caro, _ = _planillero(client, auth, "caro")
    _asignar(client, auth, otro, pid_beto, pid_caro)

    r = client.get(f"{A}/partidos/{otro}", headers=plan).get_json()["data"]
    assert r["goles_local"] is None
    assert r["marcador_visible"] is False
    assert "cronometro" not in r

    lista = client.get(f"{A}/partidos", headers=plan).get_json()["data"]
    por_id = {p["id"]: p for p in lista}
    assert por_id[otro]["goles_local"] is None

    detalle = client.get(f"{A}/partidos/{otro}/detalle", headers=plan).get_json()[
        "data"
    ]
    assert detalle["disponible"] is False

    eventos = client.get(f"{A}/eventos?partido_id={otro}", headers=plan).get_json()
    assert eventos["data"] == []


def test_planillero_si_ve_el_marcador_de_su_mesa(client, app, auth, seed):
    """La lista de su planilla (`mios=1`) muestra el marcador de sus partidos."""
    pid, plan = _planillero(client, auth, "ana")
    pid_luis, _ = _planillero(client, auth, "luis")
    _asignar(client, auth, seed["p"], pid, pid_luis)
    _con_goles(app, seed["p"])

    lista = client.get(
        f"{A}/partidos?estado=EN_CURSO&mios=1", headers=plan
    ).get_json()["data"]
    assert [p["id"] for p in lista] == [seed["p"]]
    assert lista[0]["goles_local"] == 4
    assert lista[0]["goles_visitante"] == 2

    # El acta (lo que usa la planilla) sigue completa.
    acta = client.get(f"{A}/partidos/{seed['p']}/acta", headers=plan)
    assert acta.status_code == 200
    assert acta.get_json()["data"]["partido"]["goles_local"] == 4


def test_admin_sigue_viendo_todo(client, app, auth, seed):
    _con_goles(app, seed["p"])
    r = client.get(f"{A}/partidos/{seed['p']}", headers=auth).get_json()["data"]
    assert r["goles_local"] == 4
    lista = client.get(f"{A}/partidos", headers=auth).get_json()["data"]
    assert lista[0]["goles_local"] == 4
    detalle = client.get(f"{A}/partidos/{seed['p']}/detalle", headers=auth)
    assert detalle.get_json()["data"]["disponible"] is True


def test_planillero_no_ve_actividades_ocultas(client, auth):
    r = client.post(
        f"{A}/agenda/actividades",
        headers=auth,
        json={
            "titulo": "Reunión privada",
            "fecha": "2026-12-04",
            "hora_inicio": "18:00",
            "tipo": "REUNION_TECNICA",
            "visible": False,
        },
    )
    assert r.status_code == 201, r.get_json()

    _, plan = _planillero(client, auth, "ana")

    def titulos(headers):
        data = client.get(f"{A}/agenda/actividades", headers=headers).get_json()["data"]
        return [a["titulo"] for a in data]

    assert "Reunión privada" not in titulos(plan)
    assert "Reunión privada" not in titulos({})
    assert "Reunión privada" in titulos(auth)
