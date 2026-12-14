"""Correcciones de integridad del acta detectadas en la revisión de octubre.

Cada test reproduce un caso que antes dejaba datos mal o devolvía 500.
"""

from app.utils import rate_limit

A = "/api/v1"


def _gol(client, headers, seed, minuto, equipo="e1", jugador="j1", **extra):
    return client.post(
        f"{A}/eventos",
        headers=headers,
        json={
            "partido_id": seed["p"],
            "equipo_id": seed[equipo],
            "jugador_id": seed[jugador],
            "tipo": "GOL",
            "minuto": minuto,
            **extra,
        },
    )


def _partido(app, seed):
    from app.extensions import db
    from app.models import Partido

    with app.app_context():
        p = db.session.get(Partido, seed["p"])
        return {
            "goles_local": p.goles_local,
            "t1_local": p.goles_local_t1,
            "duracion": p.duracion_tiempo,
        }


# --- Borrados que rompían el acta ---------------------------------------


def test_no_se_borra_un_partido_con_acta(client, auth, seed):
    """Antes: 500 por la FK de eventos. Ahora: 409 explicando por qué."""
    assert _gol(client, auth, seed, 3).status_code == 201
    r = client.delete(f"{A}/partidos/{seed['p']}", headers=auth)
    assert r.status_code == 409
    assert "acta" in r.get_json()["error"]["message"]


def test_tampoco_si_el_unico_evento_fue_eliminado(client, auth, seed):
    """El rastro de auditoría también cuenta: no se lo lleva el borrado."""
    ev = _gol(client, auth, seed, 3).get_json()["data"]["evento"]["id"]
    client.delete(f"{A}/eventos/{ev}", headers=auth)
    assert client.delete(f"{A}/partidos/{seed['p']}", headers=auth).status_code == 409


def test_un_partido_sin_acta_si_se_borra(client, auth, seed):
    assert client.delete(f"{A}/partidos/{seed['p']}", headers=auth).status_code == 200


def test_no_se_borra_un_jugador_con_goles(client, auth, seed, app):
    """Antes el gol quedaba con jugador_id NULL y salía de goleadores."""
    _gol(client, auth, seed, 3)
    r = client.delete(f"{A}/jugadores/{seed['j1']}", headers=auth)
    assert r.status_code == 409

    from app.models import Evento

    with app.app_context():
        assert [e.jugador_id for e in Evento.query.all()] == [seed["j1"]]


def test_un_jugador_sin_eventos_si_se_borra(client, auth, seed):
    assert client.delete(f"{A}/jugadores/{seed['j2']}", headers=auth).status_code == 200


# --- Crear partido ------------------------------------------------------


def _nuevo_partido(seed, **extra):
    return {
        "equipo_local_id": seed["e1"],
        "equipo_visitante_id": seed["e2"],
        "fecha": "2026-08-03",
        "hora": "10:00",
        "cancha": "Central",
        "categoria": "CADETE_MASCULINO",
        "grupo": "A",
        "fase": "GRUPOS",
        **extra,
    }


def test_no_se_crea_un_partido_ya_finalizado(client, auth, seed):
    r = client.post(
        f"{A}/partidos",
        headers=auth,
        json=_nuevo_partido(seed, estado="FINALIZADO", goles_local=9),
    )
    assert r.status_code == 422
    detalles = r.get_json()["error"]["details"]
    assert "estado" in detalles and "goles_local" in detalles

    tabla = client.get(f"{A}/estadisticas/posiciones").get_json()["data"]
    assert all(f["pj"] == 0 for f in tabla)


def test_crear_partido_normal_sigue_funcionando(client, auth, seed):
    r = client.post(f"{A}/partidos", headers=auth, json=_nuevo_partido(seed))
    assert r.status_code == 201
    data = r.get_json()["data"]
    assert data["estado"] == "PROGRAMADO"
    assert (data["goles_local"], data["goles_visitante"]) == (0, 0)


def test_crear_con_estado_programado_explicito_se_acepta(client, auth, seed):
    r = client.post(
        f"{A}/partidos", headers=auth, json=_nuevo_partido(seed, estado="PROGRAMADO")
    )
    assert r.status_code == 201


# --- Marcador del 1er tiempo --------------------------------------------


def _cerrar_1t(client, auth, seed):
    client.post(f"{A}/partidos/{seed['p']}/fin-primer-tiempo", headers=auth)


def _abrir_2t(client, auth, seed):
    client.post(f"{A}/partidos/{seed['p']}/iniciar-segundo-tiempo", headers=auth)


def test_borrar_un_gol_del_1t_en_el_2t_corrige_el_descanso(client, auth, seed, app):
    """Antes: 1T seguía en 2-0 y el 2T salía -1."""
    _gol(client, auth, seed, 3)
    ev = _gol(client, auth, seed, 5).get_json()["data"]["evento"]["id"]
    _cerrar_1t(client, auth, seed)
    _abrir_2t(client, auth, seed)
    assert _partido(app, seed)["t1_local"] == 2

    client.delete(f"{A}/eventos/{ev}", headers=auth)

    p = _partido(app, seed)
    assert (p["goles_local"], p["t1_local"]) == (1, 1)

    d = client.get(f"{A}/partidos/{seed['p']}/detalle", headers=auth).get_json()["data"]
    assert d["score_por_tiempo"]["segundo_tiempo"]["local"] == 0


def test_un_gol_del_2t_no_cambia_el_descanso(client, auth, seed, app):
    _gol(client, auth, seed, 3)
    _cerrar_1t(client, auth, seed)
    _abrir_2t(client, auth, seed)
    duracion = _partido(app, seed)["duracion"]

    _gol(client, auth, seed, duracion + 4)

    p = _partido(app, seed)
    assert (p["goles_local"], p["t1_local"]) == (2, 1)


def test_sin_cerrar_el_1t_el_descanso_queda_vacio(client, auth, seed, app):
    """Mientras no se cierra la mitad no hay marcador al descanso que mostrar."""
    _gol(client, auth, seed, 3)
    assert _partido(app, seed)["t1_local"] is None


# --- Registros atrasados que llegan en el descanso ----------------------


def test_gol_del_1t_que_llega_en_el_descanso_se_guarda(client, auth, seed, app):
    """La cola del celular lo reenvía después de cerrar la mitad."""
    _gol(client, auth, seed, 3)
    _cerrar_1t(client, auth, seed)

    r = _gol(client, auth, seed, 28, client_event_id="atrasado-1")
    assert r.status_code == 201
    assert r.get_json()["data"]["evento"]["tiempo"] == "PRIMER_TIEMPO"

    p = _partido(app, seed)
    assert (p["goles_local"], p["t1_local"]) == (2, 2)


def test_en_el_descanso_no_entra_nada_del_2t(client, auth, seed, app):
    _cerrar_1t(client, auth, seed)
    r = _gol(client, auth, seed, 5, tiempo="SEGUNDO_TIEMPO")
    assert r.status_code == 409
    assert "descanso" in r.get_json()["error"]["message"]


def test_gol_atrasado_de_un_1t_alargado_entra_en_el_descanso(client, auth, seed, app):
    """Si el 1er tiempo se alargó, su último gol puede pasar de la duración."""
    _cerrar_1t(client, auth, seed)
    duracion = _partido(app, seed)["duracion"]
    r = _gol(client, auth, seed, duracion + 2, tiempo="PRIMER_TIEMPO")
    assert r.status_code == 201
    assert r.get_json()["data"]["evento"]["tiempo"] == "PRIMER_TIEMPO"


# --- Deshacer en una mesa de dos ----------------------------------------


def _token_planillero(client, auth, username):
    client.post(
        f"{A}/planilleros",
        headers=auth,
        json={"nombre": username, "username": username, "password": "clave-larga-1"},
    )
    t = client.post(
        f"{A}/auth/login", json={"username": username, "password": "clave-larga-1"}
    ).get_json()["access_token"]
    return {"Authorization": f"Bearer {t}"}


def test_deshacer_solo_borra_lo_propio(client, auth, seed, app):
    """El anotador no puede deshacer lo que acaba de cargar el cronometrista."""
    ana = _token_planillero(client, auth, "ana")
    luis = _token_planillero(client, auth, "luis")

    gol_ana = _gol(client, ana, seed, 3).get_json()["data"]["evento"]["id"]
    gol_luis = _gol(client, luis, seed, 4, equipo="e2", jugador="j2").get_json()[
        "data"
    ]["evento"]["id"]

    r = client.post(f"{A}/eventos/deshacer", headers=ana, json={"partido_id": seed["p"]})
    assert r.status_code == 200
    assert r.get_json()["data"]["deleted"] == gol_ana

    from app.extensions import db
    from app.models import Evento

    with app.app_context():
        assert db.session.get(Evento, gol_luis).eliminado is False

    # Ana ya no tiene nada propio: no le toca el de Luis.
    r = client.post(f"{A}/eventos/deshacer", headers=ana, json={"partido_id": seed["p"]})
    assert r.status_code == 404


# --- Freno del login ----------------------------------------------------


def _fallar(client, n, headers_por_intento):
    return [
        client.post(
            f"{A}/auth/login",
            json={"username": "admin", "password": "mal"},
            headers=headers_por_intento(i),
        ).status_code
        for i in range(n)
    ]


def test_rotar_x_forwarded_for_ya_no_esquiva_el_freno(client):
    """Antes cada IP inventada en el header empezaba un cupo nuevo."""
    rate_limit.reiniciar()
    codigos = _fallar(
        client,
        rate_limit.MAX_INTENTOS + 1,
        lambda i: {"X-Forwarded-For": f"10.0.0.{i}"},
    )
    assert codigos[-1] == 429
    rate_limit.reiniciar()


def test_con_header_de_ip_configurado_cada_cliente_tiene_su_cupo(app, client):
    """Detrás de Cloudflare la IP viene en CF-Connecting-IP, no en la conexión."""
    rate_limit.reiniciar()
    app.config["CLIENT_IP_HEADER"] = "CF-Connecting-IP"
    try:
        bloqueado = _fallar(
            client,
            rate_limit.MAX_INTENTOS + 1,
            lambda i: {"CF-Connecting-IP": "200.1.1.1"},
        )
        assert bloqueado[-1] == 429

        # Otro cliente (otra IP real) no queda afuera por culpa del primero.
        otro = client.post(
            f"{A}/auth/login",
            json={"username": "admin", "password": "mal"},
            headers={"CF-Connecting-IP": "200.2.2.2"},
        )
        assert otro.status_code == 401
    finally:
        app.config["CLIENT_IP_HEADER"] = ""
        rate_limit.reiniciar()
