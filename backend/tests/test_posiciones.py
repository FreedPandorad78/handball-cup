"""Tests de la tabla de posiciones: puntos 2/1/0, consistencia y orden."""

from datetime import date, time


def _crear_equipo(nombre):
    from app.models import Equipo

    return Equipo(nombre=nombre, categoria="CADETE_MASCULINO", grupo="A")


def _partido_finalizado(local_id, visit_id, gl, gv):
    from app.models import Partido

    return Partido(
        equipo_local_id=local_id,
        equipo_visitante_id=visit_id,
        fecha=date(2026, 8, 3),
        hora=time(10, 0),
        cancha="Central",
        categoria="CADETE_MASCULINO",
        grupo="A",
        fase="GRUPOS",
        estado="FINALIZADO",
        goles_local=gl,
        goles_visitante=gv,
    )


def _seed_posiciones(app):
    from app.extensions import db

    with app.app_context():
        a = _crear_equipo("Alfa")
        b = _crear_equipo("Bravo")
        c = _crear_equipo("Charlie")
        db.session.add_all([a, b, c])
        db.session.flush()
        db.session.add_all(
            [
                _partido_finalizado(a.id, b.id, 3, 1),  # A gana
                _partido_finalizado(a.id, c.id, 2, 2),  # empate A-C
                _partido_finalizado(b.id, c.id, 0, 4),  # C gana
            ]
        )
        db.session.commit()


def test_posiciones_puntos_2_1_0_orden_y_consistencia(client, app):
    _seed_posiciones(app)
    filas = client.get(
        "/api/v1/estadisticas/posiciones?categoria=CADETE_MASCULINO&grupo=A"
    ).get_json()["data"]

    por_nombre = {f["nombre_equipo"]: f for f in filas}

    # Victoria = 2, empate = 1, derrota = 0.
    assert por_nombre["Alfa"]["pts"] == 3  # 1 victoria (2) + 1 empate (1)
    assert por_nombre["Charlie"]["pts"] == 3  # 1 victoria (2) + 1 empate (1)
    assert por_nombre["Bravo"]["pts"] == 0  # 2 derrotas

    # Desglose de un equipo.
    alfa = por_nombre["Alfa"]
    assert (alfa["pj"], alfa["pg"], alfa["pe"], alfa["pp"]) == (2, 1, 1, 0)
    assert (alfa["gf"], alfa["gc"], alfa["dg"]) == (5, 3, 2)

    # Consistencia PJ = PG + PE + PP en todos.
    for f in filas:
        assert f["pj"] == f["pg"] + f["pe"] + f["pp"]

    # Orden: PTS desc, DG desc, GF desc, nombre asc.
    # Charlie (3pts, DG+4) va antes que Alfa (3pts, DG+2); Bravo último.
    assert [f["nombre_equipo"] for f in filas] == ["Charlie", "Alfa", "Bravo"]


def test_posiciones_solo_finalizados(client, app):
    """Un partido EN_CURSO no debe contar en la tabla."""
    from app.extensions import db
    from app.models import Equipo, Partido

    _seed_posiciones(app)
    with app.app_context():
        alfa = Equipo.query.filter_by(nombre="Alfa").first()
        bravo = Equipo.query.filter_by(nombre="Bravo").first()
        en_curso = Partido(
            equipo_local_id=alfa.id,
            equipo_visitante_id=bravo.id,
            fecha=date(2026, 8, 4),
            hora=time(9, 0),
            cancha="X",
            categoria="CADETE_MASCULINO",
            grupo="A",
            fase="GRUPOS",
            estado="EN_CURSO",
            goles_local=9,
            goles_visitante=0,
        )
        db.session.add(en_curso)
        db.session.commit()

    filas = client.get(
        "/api/v1/estadisticas/posiciones?categoria=CADETE_MASCULINO&grupo=A"
    ).get_json()["data"]
    # Alfa sigue con 5 GF (no cuenta el 9 del partido EN_CURSO).
    alfa_fila = next(f for f in filas if f["nombre_equipo"] == "Alfa")
    assert alfa_fila["gf"] == 5
