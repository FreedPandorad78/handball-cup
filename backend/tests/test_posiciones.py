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


def test_posiciones_incluye_equipos_sin_partidos(client, app):
    """Un equipo inscrito que aún no jugó aparece en la tabla, en ceros."""
    from app.extensions import db

    _seed_posiciones(app)
    with app.app_context():
        db.session.add(_crear_equipo("Delta"))  # inscrito, sin partidos
        db.session.commit()

    filas = client.get(
        "/api/v1/estadisticas/posiciones?categoria=CADETE_MASCULINO&grupo=A"
    ).get_json()["data"]

    por_nombre = {f["nombre_equipo"]: f for f in filas}
    assert "Delta" in por_nombre, "el equipo sin partidos debe aparecer en la tabla"

    delta = por_nombre["Delta"]
    assert (delta["pj"], delta["pg"], delta["pe"], delta["pp"]) == (0, 0, 0, 0)
    assert (delta["gf"], delta["gc"], delta["dg"], delta["pts"]) == (0, 0, 0, 0)

    # Orden PTS desc, DG desc: Delta (0 pts, DG 0) queda por encima de Bravo
    # (0 pts, DG -6). Es el criterio estándar y el orden previo no se altera.
    assert [f["nombre_equipo"] for f in filas] == ["Charlie", "Alfa", "Delta", "Bravo"]


def test_posiciones_categoria_sin_partidos_lista_todos_en_cero(client, app):
    """Una categoría con equipos pero sin partidos devuelve filas en cero,
    no una lista vacía."""
    from app.extensions import db
    from app.models import Equipo

    with app.app_context():
        db.session.add_all(
            [
                Equipo(nombre="Uno", categoria="INFANTIL_FEMENINO", grupo="A"),
                Equipo(nombre="Dos", categoria="INFANTIL_FEMENINO", grupo="A"),
            ]
        )
        db.session.commit()

    filas = client.get(
        "/api/v1/estadisticas/posiciones?categoria=INFANTIL_FEMENINO&grupo=A"
    ).get_json()["data"]

    assert len(filas) == 2
    assert all(f["pj"] == 0 and f["pts"] == 0 for f in filas)
    assert [f["nombre_equipo"] for f in filas] == ["Dos", "Uno"]  # nombre asc


# --- Desempate de balonmano (2026-11-28) -------------------------------------------


def _fila(eid, nombre, pts, gf, gc, grupo="A"):
    return {"equipo_id": eid, "nombre_equipo": nombre, "categoria": "CADETE_MASCULINO", "grupo": grupo,
            "pts": pts, "gf": gf, "gc": gc, "dg": gf - gc}


def test_empate_a_puntos_lo_decide_el_enfrentamiento_directo():
    from app.services.estadisticas_service import ordenar_posiciones

    # Halcones tiene mejor diferencia general, pero perdió con Leones.
    filas = [_fila(1, "Halcones", 4, 80, 50), _fila(2, "Leones", 4, 60, 55), _fila(3, "Pumas", 0, 40, 75)]
    resultados = [(2, 1, 25, 24), (1, 3, 30, 10), (2, 3, 20, 15)]
    assert [f["nombre_equipo"] for f in ordenar_posiciones(filas, resultados)] == ["Leones", "Halcones", "Pumas"]


def test_triple_empate_mini_tabla_luego_diferencia_entre_ellos():
    from app.services.estadisticas_service import ordenar_posiciones

    # A le gana a B, B a C y C a A: 2 puntos cada uno entre ellos; decide la
    # diferencia de goles en esos tres partidos.
    filas = [_fila(1, "A", 4, 70, 60), _fila(2, "B", 4, 70, 60), _fila(3, "C", 4, 70, 60)]
    resultados = [(1, 2, 25, 20), (2, 3, 22, 21), (3, 1, 30, 20)]
    # Entre ellos: A +5-10=-5, B -5+1=-4, C -1+10=+9
    assert [f["nombre_equipo"] for f in ordenar_posiciones(filas, resultados)] == ["C", "B", "A"]


def test_sin_partido_entre_ellos_decide_la_diferencia_general():
    from app.services.estadisticas_service import ordenar_posiciones

    filas = [_fila(1, "Halcones", 2, 30, 28), _fila(2, "Leones", 2, 35, 20)]
    assert [f["nombre_equipo"] for f in ordenar_posiciones(filas, [])] == ["Leones", "Halcones"]


def test_el_desempate_no_mezcla_grupos():
    from app.services.estadisticas_service import ordenar_posiciones

    filas = [_fila(1, "A1", 2, 20, 10, "A"), _fila(2, "B1", 2, 30, 10, "B")]
    # Mismo puntaje en grupos distintos: se ordena por diferencia general, sin «directo».
    assert [f["nombre_equipo"] for f in ordenar_posiciones(filas, [(1, 2, 10, 30)])][0] == "B1"
