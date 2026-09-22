"""Rastro de auditoría y borrado lógico de eventos.

Lo que está en juego es la integridad del acta: si al final del torneo un
equipo impugna un resultado, tiene que poder reconstruirse quién anotó qué y
quién borró qué. Antes el borrado era físico y no quedaba nada.
"""


def _gol(client, auth, seed, minuto=5, jugador="j1", equipo="e1"):
    return client.post(
        "/api/v1/eventos",
        headers=auth,
        json={
            "partido_id": seed["p"],
            "equipo_id": seed[equipo],
            "jugador_id": seed[jugador],
            "tipo": "GOL",
            "minuto": minuto,
        },
    )


# --- Rastro de auditoría ------------------------------------------------------


def test_el_evento_guarda_quien_lo_registro(client, auth, seed):
    ev = _gol(client, auth, seed).get_json()["data"]["evento"]
    assert ev["registrado_por"] == "admin"
    assert ev["registrado_por_rol"] == "ADMIN"


def test_la_roja_automatica_se_atribuye_a_quien_provoco_la_tercera_exclusion(
    client, auth, seed
):
    """La pone el sistema, pero por una acción de una persona concreta."""
    for minuto in (5, 10, 15):
        r = client.post(
            "/api/v1/eventos",
            headers=auth,
            json={
                "partido_id": seed["p"],
                "equipo_id": seed["e1"],
                "jugador_id": seed["j1"],
                "tipo": "EXCLUSION_2MIN",
                "minuto": minuto,
            },
        )
    assert r.get_json()["data"]["descalificado"] is True

    acta = client.get(f"/api/v1/partidos/{seed['p']}/acta", headers=auth).get_json()
    rojas = [e for e in acta["data"]["eventos"] if e["tipo"] == "TARJETA_ROJA"]
    assert len(rojas) == 1
    assert rojas[0]["registrado_por"] == "admin"


# --- Borrado lógico -----------------------------------------------------------


def test_borrar_un_gol_deja_rastro_en_vez_de_desaparecer(client, auth, seed, app):
    from app.extensions import db
    from app.models import Evento

    ev_id = _gol(client, auth, seed).get_json()["data"]["evento"]["id"]
    client.delete(f"/api/v1/eventos/{ev_id}", headers=auth)

    with app.app_context():
        ev = db.session.get(Evento, ev_id)
        assert ev is not None, "la fila NO debe borrarse: es el registro de auditoría"
        assert ev.eliminado is True
        assert ev.eliminado_en is not None
        assert ev.eliminado_por == "admin"
        assert ev.eliminado_por_rol == "ADMIN"


def test_un_gol_borrado_no_cuenta_en_el_marcador(client, auth, seed):
    ev_id = _gol(client, auth, seed).get_json()["data"]["evento"]["id"]
    r = client.delete(f"/api/v1/eventos/{ev_id}", headers=auth)
    assert r.get_json()["data"]["partido"]["goles_local"] == 0


def test_un_gol_borrado_desaparece_del_acta(client, auth, seed):
    ev_id = _gol(client, auth, seed).get_json()["data"]["evento"]["id"]
    client.delete(f"/api/v1/eventos/{ev_id}", headers=auth)

    acta = client.get(f"/api/v1/partidos/{seed['p']}/acta", headers=auth).get_json()
    assert [e["id"] for e in acta["data"]["eventos"]] == []


def test_un_gol_borrado_no_le_cuenta_al_goleador(client, auth, seed, app):
    """El que más duele si se escapa: reaparecería en la tabla pública."""
    from app.extensions import db
    from app.models import Partido
    from app.models.partido import EstadoPartidoEnum

    ev_id = _gol(client, auth, seed).get_json()["data"]["evento"]["id"]
    client.delete(f"/api/v1/eventos/{ev_id}", headers=auth)

    # Los goleadores solo cuentan partidos FINALIZADOS.
    with app.app_context():
        p = db.session.get(Partido, seed["p"])
        p.estado = EstadoPartidoEnum.FINALIZADO
        db.session.commit()

    r = client.get("/api/v1/estadisticas/goleadores")
    assert r.get_json()["data"] == []


def test_los_goles_se_renumeran_sin_huecos_tras_borrar(client, auth, seed):
    _gol(client, auth, seed, minuto=5)
    segundo = _gol(client, auth, seed, minuto=10).get_json()["data"]["evento"]["id"]
    _gol(client, auth, seed, minuto=15)

    client.delete(f"/api/v1/eventos/{segundo}", headers=auth)

    acta = client.get(f"/api/v1/partidos/{seed['p']}/acta", headers=auth).get_json()
    ordenes = [e["orden_en_equipo"] for e in acta["data"]["eventos"]]
    assert ordenes == [1, 2]


def test_no_se_puede_borrar_dos_veces(client, auth, seed):
    ev_id = _gol(client, auth, seed).get_json()["data"]["evento"]["id"]
    assert client.delete(f"/api/v1/eventos/{ev_id}", headers=auth).status_code == 200
    r = client.delete(f"/api/v1/eventos/{ev_id}", headers=auth)
    assert r.status_code == 409
    assert "ya fue eliminado" in r.get_json()["error"]["message"]


def test_un_gol_borrado_no_bloquea_el_limite_del_equipo(client, auth, seed, app):
    """Si contara para el límite, borrar y recargar iría gastando cupo."""
    from app.services import evento_service

    with app.app_context():
        assert evento_service is not None  # el límite vive en constants

    ev_id = _gol(client, auth, seed).get_json()["data"]["evento"]["id"]
    client.delete(f"/api/v1/eventos/{ev_id}", headers=auth)
    # Vuelve a entrar sin problema.
    assert _gol(client, auth, seed, minuto=6).status_code == 201


# --- Interacción con la cola offline -----------------------------------------


def test_un_reintento_no_resucita_un_gol_borrado(client, auth, seed):
    """El caso sutil.

    El planillero anota, borra, y recién ahí llega el reintento que el celular
    tenía guardado sin señal. Si la idempotencia filtrara los borrados, diría
    "no existe" y el gol volvería: el borrado se desharía solo.
    """
    payload = {
        "partido_id": seed["p"],
        "equipo_id": seed["e1"],
        "jugador_id": seed["j1"],
        "tipo": "GOL",
        "minuto": 5,
        "client_event_id": "gol-que-se-borro",
    }
    ev_id = client.post("/api/v1/eventos", headers=auth, json=payload).get_json()[
        "data"
    ]["evento"]["id"]
    client.delete(f"/api/v1/eventos/{ev_id}", headers=auth)

    r = client.post("/api/v1/eventos", headers=auth, json=payload)

    assert r.status_code == 201
    d = r.get_json()["data"]
    assert d["duplicado"] is True
    assert d["evento"]["eliminado"] is True
    # Lo que importa: el marcador sigue en cero.
    assert d["partido"]["goles_local"] == 0


# --- Consulta del rastro (?incluir_eliminados) --------------------------------


def test_el_admin_puede_ver_los_eventos_eliminados(client, auth, seed):
    """Sin esto el rastro quedaría solo en la base, inalcanzable."""
    ev_id = _gol(client, auth, seed).get_json()["data"]["evento"]["id"]
    client.delete(f"/api/v1/eventos/{ev_id}", headers=auth)

    r = client.get(
        f"/api/v1/partidos/{seed['p']}/acta?incluir_eliminados=1", headers=auth
    )
    eventos = r.get_json()["data"]["eventos"]
    assert len(eventos) == 1
    assert eventos[0]["id"] == ev_id
    assert eventos[0]["eliminado"] is True
    assert eventos[0]["eliminado_por"] == "admin"
    assert eventos[0]["registrado_por"] == "admin"


def test_sin_el_flag_el_acta_no_los_incluye(client, auth, seed):
    ev_id = _gol(client, auth, seed).get_json()["data"]["evento"]["id"]
    client.delete(f"/api/v1/eventos/{ev_id}", headers=auth)

    r = client.get(f"/api/v1/partidos/{seed['p']}/acta", headers=auth)
    assert r.get_json()["data"]["eventos"] == []


def test_el_planillero_no_ve_los_eliminados_ni_pidiendolos(client, auth, seed, app):
    """El flag es para resolver impugnaciones, no para la cancha."""
    from app.extensions import db
    from app.models import Planillero

    ev_id = _gol(client, auth, seed).get_json()["data"]["evento"]["id"]
    client.delete(f"/api/v1/eventos/{ev_id}", headers=auth)

    with app.app_context():
        p = Planillero(nombre="Mesa 1", username="mesa1")
        p.set_password("clave-larga-1")
        db.session.add(p)
        db.session.commit()

    tok = client.post(
        "/api/v1/auth/login", json={"username": "mesa1", "password": "clave-larga-1"}
    ).get_json()["access_token"]
    cab = {"Authorization": f"Bearer {tok}"}

    r = client.get(
        f"/api/v1/partidos/{seed['p']}/acta?incluir_eliminados=1", headers=cab
    )
    assert r.status_code == 200
    assert r.get_json()["data"]["eventos"] == []


# --- El rastro NO se filtra al público ----------------------------------------

CAMPOS_AUDITORIA = {
    "registrado_por",
    "registrado_por_rol",
    "eliminado",
    "eliminado_en",
    "eliminado_por",
    "eliminado_por_rol",
}


def _finalizar(app, partido_id):
    from app.extensions import db
    from app.models import Partido
    from app.models.partido import EstadoPartidoEnum

    with app.app_context():
        p = db.session.get(Partido, partido_id)
        p.estado = EstadoPartidoEnum.FINALIZADO
        db.session.commit()


def test_el_listado_publico_no_expone_el_usuario_del_planillero(
    client, auth, seed, app
):
    """GET /eventos es público en partidos finalizados.

    El nombre de usuario del staff es la mitad de unas credenciales: no tiene
    por qué viajar a cualquiera que abra el fixture.
    """
    _gol(client, auth, seed)
    _finalizar(app, seed["p"])

    eventos = client.get(f"/api/v1/eventos?partido_id={seed['p']}").get_json()["data"]

    assert eventos, "el partido finalizado debe mostrar sus eventos"
    filtrados = CAMPOS_AUDITORIA & set(eventos[0])
    assert not filtrados, f"campos de auditoría expuestos al público: {filtrados}"


def test_el_acta_del_staff_si_lleva_el_rastro(client, auth, seed):
    """La contracara: al organizador no se le puede esconder."""
    _gol(client, auth, seed)
    acta = client.get(f"/api/v1/partidos/{seed['p']}/acta", headers=auth).get_json()
    assert CAMPOS_AUDITORIA <= set(acta["data"]["eventos"][0])


def test_un_evento_eliminado_nunca_sale_en_el_listado_publico(
    client, auth, seed, app
):
    _gol(client, auth, seed, minuto=5)
    borrado = _gol(client, auth, seed, minuto=9).get_json()["data"]["evento"]["id"]
    client.delete(f"/api/v1/eventos/{borrado}", headers=auth)
    _finalizar(app, seed["p"])

    eventos = client.get(f"/api/v1/eventos?partido_id={seed['p']}").get_json()["data"]
    assert [e["id"] for e in eventos] != []
    assert borrado not in [e["id"] for e in eventos]
