"""Reportes (fase E): Excel del torneo y lectura de actas para Estadísticas."""

import io
from datetime import date, datetime, time, timezone

import pytest
from openpyxl import load_workbook

API = "/api/v1"
CLAVE = "clave-segura-1"


def _bearer(token):
    return {"Authorization": f"Bearer {token}"}


def _cuenta(client, auth, rol, username):
    r = client.post(
        f"{API}/usuarios",
        headers=auth,
        json={"nombre": "Ana Datos", "username": username, "password": CLAVE, "rol": rol},
    )
    assert r.status_code == 201, r.get_json()
    r = client.post(f"{API}/auth/login", json={"username": username, "password": CLAVE})
    return _bearer(r.get_json()["access_token"])


@pytest.fixture()
def estadisticas(client, auth):
    return _cuenta(client, auth, "ESTADISTICAS", "datos")


@pytest.fixture()
def torneo(app, seed):
    """El partido del seed, finalizado 2-1, más uno programado y una jugada borrada."""
    from app.extensions import db
    from app.models import Equipo, Evento, Partido

    with app.app_context():
        p = db.session.get(Partido, seed["p"])
        p.estado = "FINALIZADO"
        p.goles_local, p.goles_visitante = 2, 1
        p.goles_local_t1, p.goles_visita_t1 = 1, 0
        eventos = [
            Evento(partido_id=p.id, jugador_id=seed["j1"], equipo_id=seed["e1"], tipo="GOL", minuto=5),
            Evento(partido_id=p.id, jugador_id=seed["j1"], equipo_id=seed["e1"], tipo="GOL", minuto=40,
                   tiempo="SEGUNDO_TIEMPO"),
            Evento(partido_id=p.id, jugador_id=seed["j2"], equipo_id=seed["e2"], tipo="GOL", minuto=12),
            Evento(partido_id=p.id, jugador_id=seed["j2"], equipo_id=seed["e2"], tipo="EXCLUSION_2MIN", minuto=20),
            # Borrada del acta: no debe aparecer en ningún lado.
            Evento(partido_id=p.id, jugador_id=seed["j2"], equipo_id=seed["e2"], tipo="GOL", minuto=30,
                   eliminado_en=datetime.now(timezone.utc), eliminado_por="admin"),
        ]
        db.session.add_all(eventos)
        # Un nombre que empieza por «=» no puede volverse fórmula en el Excel.
        tramposo = Equipo(nombre="=HYPERLINK(\"x\")", categoria="CADETE_MASCULINO")
        db.session.add(tramposo)
        db.session.flush()
        db.session.add(
            Partido(
                equipo_local_id=seed["e1"],
                equipo_visitante_id=tramposo.id,
                fecha=date(2026, 8, 3),
                hora=time(9, 0),
                categoria="CADETE_MASCULINO",
                fase="GRUPOS",
                estado="EN_CURSO",
                goles_local=4,
                goles_visitante=0,
            )
        )
        db.session.commit()
    return seed


def _libro(r):
    assert r.status_code == 200, r.get_data(as_text=True)[:300]
    return load_workbook(io.BytesIO(r.data))


def _filas(hoja):
    return [list(f) for f in hoja.iter_rows(min_row=2, values_only=True)]


def test_estadisticas_baja_el_excel_del_torneo(client, estadisticas, torneo):
    r = client.get(f"{API}/reportes/torneo.xlsx", headers=estadisticas)
    assert r.headers["Content-Type"].startswith("application/vnd.openxmlformats")
    assert "attachment" in r.headers["Content-Disposition"]
    assert r.headers["Cache-Control"] == "private, no-store"
    libro = _libro(r)
    assert libro.sheetnames == ["Resumen", "Posiciones", "Goleadores", "Resultados", "Jugadores", "Jugadas"]

    posiciones = _filas(libro["Posiciones"])
    local = next(f for f in posiciones if f[3] == "Local FC")
    assert local[:4] == ["Cadete Masculino", "A", 1, "Local FC"]
    assert local[4:] == [1, 1, 0, 0, 2, 1, 1, 2]

    goleadores = _filas(libro["Goleadores"])
    assert goleadores[0][:2] == [1, "Juan"] and goleadores[0][-1] == 2
    # El gol borrado no cuenta: Luis tiene 1.
    assert next(g for g in goleadores if g[1] == "Luis")[-1] == 1

    resultados = _filas(libro["Resultados"])
    assert len(resultados) == 2
    final, en_curso = resultados
    assert final[7:13] == ["Local FC", 2, 1, "Visita FC", "1-0", "Finalizado"]
    # Un partido que no terminó no muestra marcador (misma regla que el sitio).
    assert en_curso[8] is None and en_curso[9] is None and en_curso[12] == "En curso"

    jugadores = {f[4]: f for f in _filas(libro["Jugadores"])}
    assert jugadores["Juan"][5:] == [1, 2, 0, 0, 0]
    assert jugadores["Luis"][5:] == [1, 1, 0, 1, 0]

    jugadas = _filas(libro["Jugadas"])
    assert len(jugadas) == 4
    assert [j[9] for j in jugadas] == ["Gol", "Gol", "Exclusión 2'", "Gol"]
    assert jugadas[-1][5] == "2.º"


def test_un_nombre_con_igual_no_se_vuelve_formula(client, auth, torneo):
    libro = _libro(client.get(f"{API}/reportes/torneo.xlsx", headers=auth))
    hoja = libro["Resultados"]
    celda = hoja.cell(row=3, column=11)
    assert celda.value == '=HYPERLINK("x")'
    assert celda.data_type == "s"


def test_reporte_por_categoria(client, auth, torneo):
    r = client.get(f"{API}/reportes/torneo.xlsx?categoria=INFANTIL_FEMENINO", headers=auth)
    assert "infantil-femenino" in r.headers["Content-Disposition"]
    libro = _libro(r)
    assert _filas(libro["Resultados"]) == []
    assert libro["Resumen"]["B3"].value == "Infantil Femenino"
    assert client.get(f"{API}/reportes/torneo.xlsx?categoria=NO", headers=auth).status_code == 422


def test_el_reporte_sale_aunque_no_haya_nada(client, auth):
    libro = _libro(client.get(f"{API}/reportes/torneo.xlsx", headers=auth))
    assert _filas(libro["Jugadores"]) == []


def test_quien_no_baja_reportes(client, auth, app, seed):
    assert client.get(f"{API}/reportes/torneo.xlsx").status_code == 401
    entrenador = _cuenta(client, auth, "DELEGADO", "profe@gmail.com")
    assert client.get(f"{API}/reportes/torneo.xlsx", headers=entrenador).status_code == 403
    orga = _cuenta(client, auth, "ORGANIZADOR", "orga")
    assert client.get(f"{API}/reportes/torneo.xlsx", headers=orga).status_code == 200


def test_estadisticas_lee_el_acta_cerrada(client, auth, app, estadisticas, torneo):
    from app.extensions import db
    from app.models import PartidoPlanillero, Planillero

    # Aunque el partido tenga mesa asignada, Estadísticas puede leer el acta.
    with app.app_context():
        mesa = Planillero(nombre="Plan Uno", username="plan1")
        mesa.set_password(CLAVE)
        db.session.add(mesa)
        db.session.flush()
        db.session.add(PartidoPlanillero(partido_id=torneo["p"], planillero_id=mesa.id, rol="ANOTADOR"))
        db.session.commit()

    r = client.get(f"{API}/partidos/{torneo['p']}/acta", headers=estadisticas)
    assert r.status_code == 200
    acta = r.get_json()["data"]
    assert len(acta["eventos"]) == 4
    # Estadísticas también ve el rastro de jugadas borradas: lo necesita para
    # entender qué pasó en la mesa al comparar con la planilla física.
    r = client.get(f"{API}/partidos/{torneo['p']}/acta?incluir_eliminados=1", headers=estadisticas)
    assert r.status_code == 200
    assert client.get(f"{API}/partidos/9999/acta", headers=estadisticas).status_code == 404
    # El partido en curso no: su marcador todavía no es público.
    en_curso = client.get(f"{API}/partidos?estado=EN_CURSO").get_json()["data"][0]["id"]
    r = client.get(f"{API}/partidos/{en_curso}/acta", headers=estadisticas)
    assert r.status_code == 403
    assert "cuando el partido termina" in r.get_json()["error"]["message"]

    r = client.post(
        f"{API}/eventos",
        headers=estadisticas,
        json={"partido_id": torneo["p"], "jugador_id": torneo["j1"], "equipo_id": torneo["e1"], "tipo": "GOL", "minuto": 50},
    )
    assert r.status_code == 403  # cerrada: para corregirla primero se reabre
    # Reabrir sí puede (desde Verificación), pero siempre con motivo.
    assert client.post(f"{API}/partidos/{torneo['p']}/reabrir", headers=estadisticas, json={}).status_code == 422


def test_el_navegador_puede_leer_el_nombre_del_archivo(client, auth):
    r = client.get(f"{API}/reportes/torneo.xlsx", headers={**auth, "Origin": "https://ejemplo.vercel.app"})
    assert "Content-Disposition" in r.headers.get("Access-Control-Expose-Headers", "")
