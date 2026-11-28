"""Validación de inscripción al crear partidos: categoría, grupo y edición."""


def _equipos(app):
    from app.extensions import db
    from app.models import Equipo

    with app.app_context():
        cm_a1 = Equipo(nombre="CM Uno", categoria="CADETE_MASCULINO", grupo="A",
                       anio_edicion=2023)
        cm_a2 = Equipo(nombre="CM Dos", categoria="CADETE_MASCULINO", grupo="A",
                       anio_edicion=2023)
        cm_b = Equipo(nombre="CM Tres", categoria="CADETE_MASCULINO", grupo="B",
                      anio_edicion=2023)
        cf_a = Equipo(nombre="CF Uno", categoria="CADETE_FEMENINO", grupo="A",
                      anio_edicion=2023)
        otra_edicion = Equipo(nombre="CM Viejo", categoria="CADETE_MASCULINO",
                              grupo="A", anio_edicion=2019)
        db.session.add_all([cm_a1, cm_a2, cm_b, cf_a, otra_edicion])
        db.session.commit()
        return {
            "cm_a1": cm_a1.id, "cm_a2": cm_a2.id, "cm_b": cm_b.id,
            "cf_a": cf_a.id, "vieja": otra_edicion.id,
        }


def _payload(local, visitante, categoria="CADETE_MASCULINO", grupo="A"):
    return {
        "equipo_local_id": local,
        "equipo_visitante_id": visitante,
        "fecha": "2026-08-20",
        "hora": "15:00",
        "cancha": "Central",
        "categoria": categoria,
        "grupo": grupo,
        "fase": "GRUPOS",
    }


def test_crear_partido_equipos_validos(client, app, auth):
    ids = _equipos(app)
    res = client.post(
        "/api/v1/partidos", json=_payload(ids["cm_a1"], ids["cm_a2"]), headers=auth
    )
    assert res.status_code == 201, res.get_json()


def test_crear_partido_categoria_distinta(client, app, auth):
    ids = _equipos(app)
    res = client.post(
        "/api/v1/partidos", json=_payload(ids["cm_a1"], ids["cf_a"]), headers=auth
    )
    assert res.status_code == 422
    detalle = res.get_json()["error"]["details"]
    # Mensaje específico: dice qué equipo y en qué categoría está realmente.
    assert "equipo_visitante_id" in detalle
    assert "CADETE_FEMENINO" in detalle["equipo_visitante_id"]


def test_crear_partido_grupo_distinto(client, app, auth):
    ids = _equipos(app)
    res = client.post(
        "/api/v1/partidos", json=_payload(ids["cm_a1"], ids["cm_b"]), headers=auth
    )
    assert res.status_code == 422
    detalle = res.get_json()["error"]["details"]
    assert "Grupo" in detalle["equipo_visitante_id"]


def test_crear_partido_edicion_distinta(client, app, auth):
    ids = _equipos(app)
    res = client.post(
        "/api/v1/partidos", json=_payload(ids["cm_a1"], ids["vieja"]), headers=auth
    )
    assert res.status_code == 422
    detalle = res.get_json()["error"]["details"]
    assert "ediciones distintas" in detalle["equipo_visitante_id"]


def test_crear_partido_mismo_equipo(client, app, auth):
    ids = _equipos(app)
    res = client.post(
        "/api/v1/partidos", json=_payload(ids["cm_a1"], ids["cm_a1"]), headers=auth
    )
    assert res.status_code == 422
    detalle = res.get_json()["error"]["details"]
    assert "distintos" in detalle["equipo_visitante_id"]


def test_equipos_elegibles_filtra_por_categoria_y_grupo(client, app):
    _equipos(app)
    res = client.get(
        "/api/v1/equipos/elegibles?categoria=CADETE_MASCULINO&grupo=A"
    )
    assert res.status_code == 200
    nombres = {e["nombre"] for e in res.get_json()["data"]}
    assert nombres == {"CM Uno", "CM Dos", "CM Viejo"}  # no el de Grupo B ni el femenino


def test_equipos_elegibles_exige_categoria(client, app):
    _equipos(app)
    assert client.get("/api/v1/equipos/elegibles").status_code == 422
    assert client.get("/api/v1/equipos/elegibles?categoria=NADA").status_code == 422


# --- Fase final entre grupos distintos (2026-11-28) ---------------------------------


def test_final_entre_equipos_de_grupos_distintos(client, auth, app):
    from app.extensions import db
    from app.models import Equipo

    with app.app_context():
        a = Equipo(nombre="Primero A", categoria="CADETE_MASCULINO", grupo="A")
        b = Equipo(nombre="Segundo B", categoria="CADETE_MASCULINO", grupo="B")
        otra = Equipo(nombre="De Infantil", categoria="INFANTIL_MASCULINO", grupo="A")
        db.session.add_all([a, b, otra])
        db.session.commit()
        ia, ib, io = a.id, b.id, otra.id
    base = {"fecha": "2026-12-20", "hora": "10:00", "cancha": "Coliseo", "categoria": "CADETE_MASCULINO"}
    # Fase final: equipos de grupos distintos, sin grupo.
    r = client.post("/api/v1/partidos", headers=auth, json={**base, "equipo_local_id": ia, "equipo_visitante_id": ib, "fase": "SEMIFINAL", "grupo": ""})
    assert r.status_code == 201, r.get_json()
    assert r.get_json()["data"]["grupo"] == "FF"
    # En fase de grupos sigue exigiendo el mismo grupo.
    r = client.post("/api/v1/partidos", headers=auth, json={**base, "hora": "11:20", "equipo_local_id": ia, "equipo_visitante_id": ib, "fase": "GRUPOS", "grupo": "A"})
    assert r.status_code == 422
    # Y la categoría se sigue validando también en la fase final.
    r = client.post("/api/v1/partidos", headers=auth, json={**base, "hora": "12:40", "equipo_local_id": ia, "equipo_visitante_id": io, "fase": "FINAL", "grupo": ""})
    assert r.status_code == 422


def test_la_fase_final_no_suma_en_la_tabla(client, auth, app):
    from app.extensions import db
    from app.models import Equipo, Partido
    from datetime import date, time

    with app.app_context():
        a = Equipo(nombre="Primero A", categoria="CADETE_MASCULINO", grupo="A")
        b = Equipo(nombre="Segundo B", categoria="CADETE_MASCULINO", grupo="B")
        db.session.add_all([a, b])
        db.session.flush()
        db.session.add(Partido(equipo_local_id=a.id, equipo_visitante_id=b.id, fecha=date(2026, 12, 20), hora=time(10, 0),
                               cancha="C", categoria="CADETE_MASCULINO", grupo="FF", fase="FINAL", estado="FINALIZADO",
                               goles_local=30, goles_visitante=20))
        db.session.commit()
    filas = client.get("/api/v1/estadisticas/posiciones?categoria=CADETE_MASCULINO").get_json()["data"]
    assert all(f["pj"] == 0 for f in filas)
