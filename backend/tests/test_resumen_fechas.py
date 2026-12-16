"""El inicio muestra hasta cuándo va el torneo (2026-12-15): la premiación
del sábado cuenta aunque las finales todavía no estén cargadas."""

from datetime import date, time

API = "/api/v1"


def _actividad(app, fecha, visible=True):
    from app.extensions import db
    from app.models import ActividadAgenda

    with app.app_context():
        db.session.add(ActividadAgenda(titulo="Premiación", fecha=fecha,
                                       hora_inicio=time(17, 0), visible=visible))
        db.session.commit()


def _resumen(client):
    return client.get(f"{API}/estadisticas/resumen").get_json()["data"]


def test_la_agenda_alarga_el_final_del_torneo(client, app, seed):
    assert _resumen(client)["fecha_fin"] == "2026-08-02"
    _actividad(app, date(2026, 8, 5))
    r = _resumen(client)
    assert (r["fecha_inicio"], r["fecha_fin"]) == ("2026-08-02", "2026-08-05")


def test_una_actividad_oculta_o_anterior_no_cambia_nada(client, app, seed):
    _actividad(app, date(2026, 8, 9), visible=False)
    _actividad(app, date(2026, 7, 30))
    r = _resumen(client)
    assert (r["fecha_inicio"], r["fecha_fin"]) == ("2026-08-02", "2026-08-02")


def test_sin_partidos_no_inventa_fechas(client, app):
    _actividad(app, date(2026, 8, 5))
    assert _resumen(client)["fecha_fin"] is None
