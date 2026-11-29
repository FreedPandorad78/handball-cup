"""Edición de un partido desde el admin (PUT /partidos/<id>).

Fecha, hora, cancha y fase se pueden cambiar siempre (reprogramar es normal en
un torneo). Equipos, categoría y grupo solo mientras el partido esté
PROGRAMADO y sin acta: cambiarlos después dejaría goles y sanciones colgando
de un equipo que ya no juega ese partido.
"""

from datetime import date, time


def _equipos(app, categoria="CADETE_MASCULINO", grupo="A", n=3, prefijo="Eq"):
    from app.extensions import db
    from app.models import Equipo

    with app.app_context():
        equipos = [
            Equipo(nombre=f"{prefijo} {i}", categoria=categoria, grupo=grupo)
            for i in range(n)
        ]
        db.session.add_all(equipos)
        db.session.commit()
        return [e.id for e in equipos]


def _partido(app, local, visitante, estado="PROGRAMADO", con_gol=False):
    from app.extensions import db
    from app.models import Evento, Jugador, Partido

    with app.app_context():
        p = Partido(
            equipo_local_id=local,
            equipo_visitante_id=visitante,
            fecha=date(2026, 12, 5),
            hora=time(9, 0),
            cancha="Coliseo",
            categoria="CADETE_MASCULINO",
            grupo="A",
            fase="GRUPOS",
            estado=estado,
            goles_local=1 if con_gol else 0,
            goles_visitante=0,
        )
        db.session.add(p)
        db.session.flush()
        if con_gol:
            j = Jugador(nombre="Goleador", numero_camiseta=9, equipo_id=local)
            db.session.add(j)
            db.session.flush()
            db.session.add(
                Evento(partido_id=p.id, equipo_id=local, jugador_id=j.id,
                       tipo="GOL", minuto=3)
            )
        db.session.commit()
        return p.id


def test_reprogramar_fecha_hora_cancha(client, app, auth):
    a, b, _ = _equipos(app)
    pid = _partido(app, a, b)
    r = client.put(
        f"/api/v1/partidos/{pid}",
        json={"fecha": "2026-12-06", "hora": "15:30", "cancha": "Cancha 2"},
        headers=auth,
    )
    assert r.status_code == 200, r.get_json()
    d = r.get_json()["data"]
    assert d["fecha"] == "2026-12-06"
    assert d["hora"].startswith("15:30")
    assert d["cancha"] == "Cancha 2"


def test_reprogramar_se_permite_con_acta(client, app, auth):
    a, b, _ = _equipos(app)
    pid = _partido(app, a, b, estado="EN_CURSO", con_gol=True)
    r = client.put(f"/api/v1/partidos/{pid}", json={"cancha": "Cancha 3"}, headers=auth)
    assert r.status_code == 200


def test_cambiar_equipo_en_programado_valido(client, app, auth):
    a, b, c = _equipos(app)
    pid = _partido(app, a, b)
    r = client.put(
        f"/api/v1/partidos/{pid}", json={"equipo_visitante_id": c}, headers=auth
    )
    assert r.status_code == 200
    assert r.get_json()["data"]["equipo_visitante_id"] == c


def test_cambiar_equipo_de_otra_categoria_rechazado(client, app, auth):
    a, b, _ = _equipos(app)
    (otro,) = _equipos(app, categoria="INFANTIL_FEMENINO", n=1, prefijo="Fem")
    pid = _partido(app, a, b)
    r = client.put(
        f"/api/v1/partidos/{pid}", json={"equipo_visitante_id": otro}, headers=auth
    )
    assert r.status_code == 422
    assert "equipo_visitante_id" in r.get_json()["error"]["details"]


def test_cambiar_categoria_sin_cambiar_equipos_rechazado(client, app, auth):
    a, b, _ = _equipos(app)
    pid = _partido(app, a, b)
    r = client.put(
        f"/api/v1/partidos/{pid}", json={"categoria": "INFANTIL_MASCULINO"},
        headers=auth,
    )
    assert r.status_code == 422


def test_cambiar_equipo_con_acta_bloqueado(client, app, auth):
    a, b, c = _equipos(app)
    pid = _partido(app, a, b, estado="EN_CURSO", con_gol=True)
    r = client.put(
        f"/api/v1/partidos/{pid}", json={"equipo_local_id": c}, headers=auth
    )
    assert r.status_code == 409
    # El partido siguió con su equipo original.
    d = client.get(f"/api/v1/partidos/{pid}", headers=auth).get_json()["data"]
    assert d["equipo_local_id"] == a


def test_cambiar_equipo_en_finalizado_bloqueado(client, app, auth):
    a, b, c = _equipos(app)
    pid = _partido(app, a, b, estado="FINALIZADO", con_gol=True)
    r = client.put(
        f"/api/v1/partidos/{pid}", json={"equipo_visitante_id": c}, headers=auth
    )
    assert r.status_code == 409


def test_reenviar_los_mismos_equipos_con_acta_no_bloquea(client, app, auth):
    """El formulario manda todos los campos; los que no cambian no cuentan."""
    a, b, _ = _equipos(app)
    pid = _partido(app, a, b, estado="EN_CURSO", con_gol=True)
    r = client.put(
        f"/api/v1/partidos/{pid}",
        json={
            "equipo_local_id": a,
            "equipo_visitante_id": b,
            "categoria": "CADETE_MASCULINO",
            "grupo": "a",
            "hora": "10:00",
        },
        headers=auth,
    )
    assert r.status_code == 200, r.get_json()


def _crear(client, auth, local, visitante, **extra):
    return client.post(
        "/api/v1/partidos",
        headers=auth,
        json={
            "equipo_local_id": local,
            "equipo_visitante_id": visitante,
            "fecha": "2026-12-20",
            "hora": "10:00",
            "cancha": "Coliseo",
            "categoria": "CADETE_MASCULINO",
            "grupo": "A",
            "fase": "FINAL",
            **extra,
        },
    )


def test_minutos_de_cada_tiempo_al_crear(client, auth, app):
    a, b, _ = _equipos(app)
    sin = _crear(client, auth, a, b)
    assert sin.status_code == 201 and sin.get_json()["data"]["duracion_tiempo"] == 30
    con = _crear(client, auth, a, b, duracion_tiempo=25, hora="11:30")
    assert con.status_code == 201
    p = con.get_json()["data"]
    assert p["duracion_tiempo"] == 25 and p["minuto_maximo"] == 25
    for malo in (0, 60, "30", True):
        r = _crear(client, auth, a, b, duracion_tiempo=malo)
        assert r.status_code == 422 and "duracion_tiempo" in r.get_json()["error"]["details"]


def test_minutos_de_cada_tiempo_solo_antes_de_iniciar(client, auth, app):
    a, b, c = _equipos(app)
    programado = _partido(app, a, b)
    r = client.put(f"/api/v1/partidos/{programado}", headers=auth, json={"duracion_tiempo": 20})
    assert r.status_code == 200 and r.get_json()["data"]["duracion_tiempo"] == 20

    en_curso = _partido(app, a, c, estado="EN_CURSO")
    r = client.put(f"/api/v1/partidos/{en_curso}", headers=auth, json={"duracion_tiempo": 20})
    assert r.status_code == 409
    # El formulario manda todo junto: el mismo valor no es un cambio.
    r = client.put(
        f"/api/v1/partidos/{en_curso}", headers=auth, json={"duracion_tiempo": 30, "cancha": "Otra"}
    )
    assert r.status_code == 200
