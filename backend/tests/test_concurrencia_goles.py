"""Dos goles al mismo tiempo (los dos celulares de la mesa) no se pierden
(2026-11-28). Solo corre en Postgres: SQLite no tiene candados de fila. En
SQLite se salta; correr con TEST_DATABASE_URL antes de desplegar."""
import os
import threading

import pytest


@pytest.mark.skipif("postgresql" not in os.environ.get("DATABASE_URL", ""), reason="solo Postgres")
def test_goles_simultaneos_no_se_pierden(app, seed):
    from app.extensions import db
    from app.models import Evento, Partido
    from app.services import evento_service

    errores = []
    barrera = threading.Barrier(2)

    def anotar(n):
        with app.app_context():
            try:
                barrera.wait()
                for i in range(10):
                    with app.test_request_context():
                        evento_service.create_evento({
                            "partido_id": seed["p"], "equipo_id": seed["e1"], "jugador_id": seed["j1"],
                            "tipo": "GOL", "minuto": 5, "client_event_id": f"t{n}-{i}",
                        })
            except Exception as e:  # noqa: BLE001
                errores.append(repr(e))
            finally:
                db.session.remove()

    hilos = [threading.Thread(target=anotar, args=(n,)) for n in (1, 2)]
    for h in hilos:
        h.start()
    for h in hilos:
        h.join()
    assert not errores, errores
    with app.app_context():
        goles = Evento.query.filter_by(partido_id=seed["p"], tipo="GOL").count()
        marcador = db.session.get(Partido, seed["p"]).goles_local
        ordenes = sorted(e.orden_en_equipo for e in Evento.query.filter_by(partido_id=seed["p"], tipo="GOL"))
    assert goles == 20 and marcador == 20
    assert ordenes == list(range(1, 21))  # sin «orden» repetido
