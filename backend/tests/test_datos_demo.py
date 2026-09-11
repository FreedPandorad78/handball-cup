"""El interruptor que separa los datos reales de los de la demo."""

import os

import pytest


@pytest.fixture()
def mixto(app):
    """Un equipo real y uno demo, cada uno con jugador y partido finalizado."""
    from datetime import date, time

    from app.extensions import db
    from app.models import Equipo, Evento, Jugador, Partido

    with app.app_context():
        reales = [
            Equipo(nombre="Real A", categoria="CADETE_MASCULINO"),
            Equipo(nombre="Real B", categoria="CADETE_MASCULINO"),
        ]
        demos = [
            Equipo(nombre="Demo A", categoria="CADETE_MASCULINO", origen="seed_demo"),
            Equipo(nombre="Demo B", categoria="CADETE_MASCULINO", origen="seed_demo"),
        ]
        db.session.add_all([*reales, *demos])
        db.session.flush()

        jr = Jugador(nombre="Jug Real", numero_camiseta=7, equipo_id=reales[0].id)
        jd = Jugador(
            nombre="Jug Demo",
            numero_camiseta=7,
            equipo_id=demos[0].id,
            origen="seed_demo",
        )
        db.session.add_all([jr, jd])

        def _partido(a, b, origen):
            return Partido(
                equipo_local_id=a.id,
                equipo_visitante_id=b.id,
                fecha=date(2026, 8, 2),
                hora=time(15, 0),
                categoria="CADETE_MASCULINO",
                fase="GRUPOS",
                estado="FINALIZADO",
                goles_local=1,
                goles_visitante=0,
                origen=origen,
            )

        pr, pd = _partido(*reales, None), _partido(*demos, "seed_demo")
        db.session.add_all([pr, pd])
        db.session.flush()
        db.session.add_all([
            Evento(partido_id=pr.id, equipo_id=reales[0].id, jugador_id=jr.id,
                   tipo="GOL", minuto=5),
            Evento(partido_id=pd.id, equipo_id=demos[0].id, jugador_id=jd.id,
                   tipo="GOL", minuto=5),
        ])
        db.session.commit()


@pytest.fixture()
def ocultar_demo():
    os.environ["OCULTAR_DATOS_DEMO"] = "1"
    yield
    os.environ.pop("OCULTAR_DATOS_DEMO", None)


def _datos(res):
    return res.get_json()["data"]


def test_por_defecto_se_ve_todo(client, mixto):
    """El interruptor viene apagado: hoy nada cambia."""
    assert len(_datos(client.get("/api/v1/equipos"))) == 4
    assert len(_datos(client.get("/api/v1/jugadores"))) == 2
    assert len(_datos(client.get("/api/v1/partidos"))) == 2
    assert len(_datos(client.get("/api/v1/estadisticas/goleadores"))) == 2


def test_encendido_oculta_los_datos_demo(client, mixto, ocultar_demo):
    assert len(_datos(client.get("/api/v1/equipos"))) == 2
    assert len(_datos(client.get("/api/v1/jugadores"))) == 1
    assert len(_datos(client.get("/api/v1/partidos"))) == 1

    goleadores = _datos(client.get("/api/v1/estadisticas/goleadores"))
    assert [g["nombre_jugador"] for g in goleadores] == ["Jug Real"]

    posiciones = _datos(client.get("/api/v1/estadisticas/posiciones"))
    assert {f["nombre_equipo"] for f in posiciones} == {"Real A", "Real B"}


def test_el_resumen_tambien_respeta_el_interruptor(client, mixto, ocultar_demo):
    r = _datos(client.get("/api/v1/estadisticas/resumen"))
    assert r["equipos"] == 2
    assert r["jugadores"] == 1
    assert r["partidos_jugados"] == 1
    assert r["goles"] == 1


def test_resumen_coincide_con_el_calculo_largo(client, mixto):
    """Los números del resumen son los mismos que daban las listas completas."""
    r = _datos(client.get("/api/v1/estadisticas/resumen"))
    equipos = _datos(client.get("/api/v1/equipos"))
    finalizados = _datos(client.get("/api/v1/partidos?estado=FINALIZADO"))
    posiciones = _datos(client.get("/api/v1/estadisticas/posiciones"))

    assert r["equipos"] == len(equipos)
    assert r["partidos_jugados"] == len(finalizados)
    assert r["goles"] == sum(f["gf"] for f in posiciones)
    assert r["fecha_inicio"] == min(p["fecha"] for p in finalizados)


def test_limpiar_demo_borra_solo_lo_marcado(app, mixto):
    from app.models import Equipo, Evento, Jugador, Partido
    from app.services import seed_demo_service

    with app.app_context():
        assert seed_demo_service.contar_demo() == {
            "equipos": 2,
            "jugadores": 1,
            "partidos": 1,
        }
        assert seed_demo_service.equipos_demo_en_uso_real() == []

        seed_demo_service.limpiar_demo()

        assert Equipo.query.count() == 2
        assert Jugador.query.count() == 1
        assert Partido.query.count() == 1
        assert Evento.query.count() == 1  # el gol del partido demo se fue con él


def test_limpiar_demo_detecta_equipos_demo_en_partidos_reales(app):
    """No se puede borrar un equipo demo del que cuelga un partido real."""
    from datetime import date, time

    from app.extensions import db
    from app.models import Equipo, Partido
    from app.services import seed_demo_service

    with app.app_context():
        d1 = Equipo(nombre="Demo 1", categoria="CADETE_MASCULINO", origen="seed_demo")
        d2 = Equipo(nombre="Demo 2", categoria="CADETE_MASCULINO", origen="seed_demo")
        db.session.add_all([d1, d2])
        db.session.flush()
        db.session.add(
            Partido(
                equipo_local_id=d1.id,
                equipo_visitante_id=d2.id,
                fecha=date(2026, 8, 2),
                hora=time(15, 0),
                categoria="CADETE_MASCULINO",
                fase="GRUPOS",
                origen=None,  # partido REAL con equipos de la demo
            )
        )
        db.session.commit()

        conflictos = seed_demo_service.equipos_demo_en_uso_real()
        assert len(conflictos) == 1
        assert conflictos[0]["local"] == "Demo 1"
