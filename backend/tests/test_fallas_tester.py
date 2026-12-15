"""Fallas encontradas en la revisión de tester (2026-11-23).

1. Cambiar la categoría o el grupo de un equipo con partidos rompía la tabla.
2. Los textos largos daban 500 («Error interno») en vez de un aviso claro.
3. Cerrar un acta reabierta borraba la constancia de la reapertura.
4. Equipos duplicados, fechas absurdas y dos partidos en la misma cancha.
"""

from datetime import date, time

import pytest
from sqlalchemy.exc import DataError

from tests.conftest import mvp_para

API = "/api/v1"
LARGO = "Texto largo " * 100  # 1200 caracteres


@pytest.fixture()
def torneo(app):
    """Cuatro equipos de Cadete Masculino (grupo A) y un partido de grupos."""
    from app.extensions import db
    from app.models import Equipo, Partido

    with app.app_context():
        eqs = [Equipo(nombre=n, categoria="CADETE_MASCULINO", grupo="A") for n in ("Halcones", "Leones", "Pumas", "Tigres")]
        db.session.add_all(eqs)
        db.session.flush()
        p = Partido(
            equipo_local_id=eqs[0].id, equipo_visitante_id=eqs[1].id, fecha=date(2026, 12, 16),
            hora=time(8, 0), cancha="Coliseo", categoria="CADETE_MASCULINO", grupo="A", fase="GRUPOS",
        )
        db.session.add(p)
        db.session.commit()
        return {"eq": [e.id for e in eqs], "p": p.id}


# --- 1. Categoría y grupo de un equipo con partidos ------------------------------


def test_no_cambia_la_categoria_de_un_equipo_con_partidos(client, auth, torneo):
    r = client.put(f"{API}/equipos/{torneo['eq'][0]}", headers=auth, json={"categoria": "INFANTIL_FEMENINO"})
    assert r.status_code == 409
    assert "partido" in r.get_json()["error"]["message"]
    tabla = client.get(f"{API}/estadisticas/posiciones?categoria=CADETE_MASCULINO").get_json()["data"]
    assert any(f["nombre_equipo"] == "Halcones" for f in tabla)


def test_no_cambia_el_grupo_de_un_equipo_con_partidos_de_grupos(client, auth, torneo):
    r = client.put(f"{API}/equipos/{torneo['eq'][0]}", headers=auth, json={"grupo": "B"})
    assert r.status_code == 409
    assert "Fixture" in r.get_json()["error"]["message"]


def test_sin_partidos_si_se_cambian_y_mandar_lo_mismo_no_es_cambio(client, auth, torneo):
    # Pumas no tiene partidos: se puede mover.
    r = client.put(f"{API}/equipos/{torneo['eq'][2]}", headers=auth, json={"grupo": "B", "categoria": "INFANTIL_MASCULINO"})
    assert r.status_code == 200, r.get_json()
    # Halcones sí tiene: el formulario manda todo junto y con los mismos valores pasa.
    r = client.put(
        f"{API}/equipos/{torneo['eq'][0]}", headers=auth,
        json={"nombre": "Halcones FC", "categoria": "CADETE_MASCULINO", "grupo": "a"},
    )
    assert r.status_code == 200, r.get_json()


def test_grupo_si_se_cambia_con_partidos_que_no_son_de_grupos(client, auth, app, torneo):
    from app.extensions import db
    from app.models import Partido

    with app.app_context():
        db.session.get(Partido, torneo["p"]).fase = "FINAL"
        db.session.commit()
    r = client.put(f"{API}/equipos/{torneo['eq'][0]}", headers=auth, json={"grupo": "B"})
    assert r.status_code == 200


# --- 2. Textos largos: aviso claro, nunca 500 ------------------------------------


@pytest.mark.parametrize(
    "ruta, cuerpo, campo",
    [
        ("/equipos", {"nombre": LARGO, "categoria": "CADETE_MASCULINO"}, "nombre"),
        ("/equipos", {"nombre": "Zorros", "categoria": "CADETE_MASCULINO", "grupo": "Grupo de la muerte"}, "grupo"),
        ("/agenda/actividades", {"titulo": LARGO, "fecha": "2026-12-16", "hora_inicio": "10:00", "tipo": "OTRO"}, "titulo"),
        ("/galeria", {"titulo": LARGO, "image_url": "https://x.com/a.jpg", "anio": 2026}, "titulo"),
        ("/planilleros", {"nombre": LARGO, "username": "largo1", "password": "clave-segura-1"}, "nombre"),
        ("/planilleros", {"nombre": "Ana Ruiz", "username": "u" * 200, "password": "clave-segura-1"}, "username"),
    ],
)
def test_textos_largos_dan_422_con_el_campo(client, auth, ruta, cuerpo, campo):
    r = client.post(f"{API}{ruta}", headers=auth, json=cuerpo)
    assert r.status_code == 422, r.get_json()
    assert "Máximo" in r.get_json()["error"]["details"][campo]


def test_jugador_cancha_y_fase_largos(client, auth, torneo):
    r = client.post(f"{API}/jugadores", headers=auth, json={"nombre": LARGO, "numero_camiseta": 9, "equipo_id": torneo["eq"][0]})
    assert r.status_code == 422 and "nombre" in r.get_json()["error"]["details"]
    for campo in ("cancha", "fase"):
        r = client.put(f"{API}/partidos/{torneo['p']}", headers=auth, json={campo: LARGO})
        assert r.status_code == 422 and campo in r.get_json()["error"]["details"]


def test_red_de_seguridad_para_errores_de_la_base(app, client):
    """Si un texto largo se escapa de las validaciones, la base lo rechaza y
    la API responde 422 claro (antes: 500 «Error interno»)."""

    @app.get("/api/v1/_prueba_data_error")
    def _falla():
        raise DataError("INSERT", {}, Exception("value too long"))

    r = client.get("/api/v1/_prueba_data_error")
    assert r.status_code == 422
    assert "demasiado largo" in r.get_json()["error"]["message"]


# --- 3. Observaciones del acta ----------------------------------------------------


def _en_curso_con_arbitros(app, partido_id):
    from app.extensions import db
    from app.models import Arbitro, Partido

    with app.app_context():
        a, b = Arbitro(nombre="Árbitro Uno"), Arbitro(nombre="Árbitro Dos")
        db.session.add_all([a, b])
        p = db.session.get(Partido, partido_id)
        p.estado = "EN_CURSO"
        p.arbitros = [a, b]
        db.session.commit()


def _finalizar(client, auth, pid, obs=None):
    cuerpo = {"planillero_nombre": "Marta Ruiz", "mvp_jugador_id": mvp_para(client.application, pid)}
    if obs is not None:
        cuerpo["observaciones"] = obs
    return client.post(f"{API}/partidos/{pid}/finalizar", headers=auth, json=cuerpo)


def test_cerrar_un_acta_reabierta_conserva_la_constancia(client, auth, app, torneo):
    pid = torneo["p"]
    _en_curso_con_arbitros(app, pid)
    assert _finalizar(client, auth, pid, "Lluvia en el 2do tiempo").status_code == 200
    r = client.post(f"{API}/partidos/{pid}/reabrir", headers=auth, json={"motivo": "Gol mal asignado"})
    assert r.status_code == 200
    r = _finalizar(client, auth, pid, "Se corrigió el gol del 7")
    assert r.status_code == 200
    obs = r.get_json()["data"]["observaciones"]
    assert "Lluvia en el 2do tiempo" in obs
    assert "[Acta reabierta" in obs and "Gol mal asignado" in obs
    assert obs.endswith("Se corrigió el gol del 7")


def test_una_nota_vacia_no_borra_las_observaciones(client, auth, app, torneo):
    pid = torneo["p"]
    _en_curso_con_arbitros(app, pid)
    _finalizar(client, auth, pid, "Nota original")
    client.post(f"{API}/partidos/{pid}/reabrir", headers=auth, json={"motivo": "Revisión"})
    r = _finalizar(client, auth, pid, "   ")
    assert "Nota original" in r.get_json()["data"]["observaciones"]


def test_observaciones_demasiado_largas_dan_422_y_no_cierran(client, auth, app, torneo):
    pid = torneo["p"]
    _en_curso_con_arbitros(app, pid)
    r = _finalizar(client, auth, pid, "x" * 1001)
    assert r.status_code == 422
    assert "caben 1000" in r.get_json()["error"]["details"]["observaciones"]
    p = client.get(f"{API}/partidos/{pid}", headers=auth).get_json()["data"]
    assert p["estado"] == "EN_CURSO"


def test_motivo_y_firma_con_tipos_raros_no_dan_500(client, auth, app, torneo):
    pid = torneo["p"]
    _en_curso_con_arbitros(app, pid)
    r = client.post(f"{API}/partidos/{pid}/finalizar", headers=auth, json={"planillero_nombre": 123})
    assert r.status_code == 422
    r = client.post(f"{API}/partidos/{pid}/finalizar", headers=auth, json={"planillero_nombre": "x" * 200})
    assert r.status_code == 422
    _finalizar(client, auth, pid)
    r = client.post(f"{API}/partidos/{pid}/reabrir", headers=auth, json={"motivo": 5})
    assert r.status_code == 422
    r = client.post(f"{API}/partidos/{pid}/reabrir", headers=auth, json={"motivo": "m" * 1200})
    assert r.status_code == 422 and "motivo" in r.get_json()["error"]["details"]


# --- 4. Menores -------------------------------------------------------------------


def test_equipo_duplicado_en_la_categoria(client, auth, torneo):
    r = client.post(f"{API}/equipos", headers=auth, json={"nombre": "  LEÓNES ".replace("Ó", "O"), "categoria": "CADETE_MASCULINO"})
    assert r.status_code == 409
    # En otra categoría sí se puede.
    r = client.post(f"{API}/equipos", headers=auth, json={"nombre": "Leones", "categoria": "INFANTIL_FEMENINO"})
    assert r.status_code == 201
    # Renombrar a uno existente tampoco.
    r = client.put(f"{API}/equipos/{torneo['eq'][2]}", headers=auth, json={"nombre": "halcones"})
    assert r.status_code == 409


def test_fecha_absurda(client, auth, torneo):
    r = client.put(f"{API}/partidos/{torneo['p']}", headers=auth, json={"fecha": "1900-01-01"})
    assert r.status_code == 422 and "fecha" in r.get_json()["error"]["details"]


def test_misma_cancha_misma_hora(client, auth, torneo):
    cuerpo = {
        "equipo_local_id": torneo["eq"][2], "equipo_visitante_id": torneo["eq"][3], "fecha": "2026-12-16",
        "hora": "08:00", "cancha": " coliseo ", "categoria": "CADETE_MASCULINO", "grupo": "A", "fase": "GRUPOS",
    }
    r = client.post(f"{API}/partidos", headers=auth, json=cuerpo)
    assert r.status_code == 409 and "Halcones vs Leones" in r.get_json()["error"]["message"]
    r = client.post(f"{API}/partidos", headers=auth, json={**cuerpo, "cancha": "Cancha 2"})
    assert r.status_code == 201
    nuevo = r.get_json()["data"]["id"]
    # Moverlo a la cancha ocupada tampoco; editar el propio partido sin moverlo sí.
    assert client.put(f"{API}/partidos/{nuevo}", headers=auth, json={"cancha": "Coliseo"}).status_code == 409
    assert client.put(f"{API}/partidos/{torneo['p']}", headers=auth, json={"cancha": "Coliseo", "fase": "GRUPOS"}).status_code == 200
