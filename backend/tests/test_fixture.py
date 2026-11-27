"""Generador del fixture de la fase de grupos."""

from collections import Counter
from datetime import date, time

import pytest

API = "/api/v1"
CAT = "CADETE_MASCULINO"
NOMBRES = ["Halcones", "Leones", "Pumas", "Tigres", "Zorros", "Osos", "Lobos", "Toros"]


def _config(**over):
    base = {
        "categorias": [CAT],
        "desde": "2026-12-16",
        "hasta": "2026-12-20",
        "dias_sin_partidos": [],
        "canchas": ["Coliseo", "Cancha 2"],
        "hora_inicio": "08:00",
        "hora_fin": "17:00",
        "minutos_por_partido": 70,
        "duracion_tiempo": 25,
    }
    base.update(over)
    return base


@pytest.fixture()
def equipos(app):
    """Crea n equipos reales en CAT (y uno demo que no debe contar)."""
    from app.extensions import db
    from app.models import Equipo

    def crear(n, grupos=None, categoria=CAT):
        with app.app_context():
            ids = []
            for i in range(n):
                e = Equipo(
                    nombre=NOMBRES[i],
                    categoria=categoria,
                    grupo=(grupos[i] if grupos else "A"),
                )
                db.session.add(e)
                db.session.flush()
                ids.append(e.id)
            db.session.add(Equipo(nombre="Demo FC", categoria=categoria, origen="seed_demo"))
            db.session.commit()
            return ids

    return crear


def _preview(client, auth, **over):
    r = client.post(f"{API}/fixture/previsualizar", headers=auth, json=_config(**over))
    assert r.status_code == 200, r.get_json()
    return r.get_json()["data"]


def _contar_partidos(app):
    from app.models import Partido

    with app.app_context():
        return Partido.query.count()


def _cuenta(client, auth, rol):
    r = client.post(
        f"{API}/usuarios",
        headers=auth,
        json={"nombre": "Ana Ruiz", "username": rol.lower(), "password": "clave-segura-1", "rol": rol},
    )
    assert r.status_code == 201, r.get_json()
    r = client.post(f"{API}/auth/login", json={"username": rol.lower(), "password": "clave-segura-1"})
    return {"Authorization": f"Bearer {r.get_json()['access_token']}"}


def test_estado_muestra_solo_equipos_reales(client, auth, equipos):
    equipos(3)
    r = client.get(f"{API}/fixture", headers=auth)
    assert r.status_code == 200
    cat = next(c for c in r.get_json()["data"]["categorias"] if c["categoria"] == CAT)
    assert [e["nombre"] for e in cat["equipos"]] == ["Halcones", "Leones", "Pumas"]
    assert cat["partidos_grupos"] == 0


def test_todos_contra_todos_un_partido_por_dia_y_jornadas_en_orden(client, auth, equipos, app):
    equipos(4)
    plan = _preview(client, auth)
    assert plan["errores"] == [] and plan["sin_lugar"] == []
    partidos = plan["partidos"]
    assert len(partidos) == 6
    cruces = {frozenset((p["local"]["id"], p["visitante"]["id"])) for p in partidos}
    assert len(cruces) == 6  # cada par una sola vez
    por_dia = Counter((p["fecha"], eid) for p in partidos for eid in (p["local"]["id"], p["visitante"]["id"]))
    assert max(por_dia.values()) == 1
    # Jornada 1 el primer día, 2 el segundo, 3 el tercero.
    assert {p["jornada"]: p["fecha"] for p in partidos} == {
        1: "2026-12-16", 2: "2026-12-17", 3: "2026-12-18"
    }
    # Localía repartida: nadie es local en las 3.
    locales = Counter(p["local"]["id"] for p in partidos)
    assert max(locales.values()) <= 2
    assert plan["resumen"] == [{"categoria": CAT, "grupo": "A", "equipos": 4, "partidos": 6, "jornadas": 3}]
    assert _contar_partidos(app) == 0  # la vista previa no guarda


def test_impares_y_dos_grupos(client, auth, equipos):
    equipos(8, grupos=list("AAAAABBB"))
    plan = _preview(client, auth)
    assert plan["errores"] == []
    por_grupo = Counter(p["grupo"] for p in plan["partidos"])
    assert por_grupo == {"A": 10, "B": 3}
    # Ningún cruce entre grupos.
    grupo_de = {}
    for p in plan["partidos"]:
        for lado in ("local", "visitante"):
            grupo_de.setdefault(p[lado]["id"], p["grupo"])
            assert grupo_de[p[lado]["id"]] == p["grupo"]


def test_grupo_de_un_solo_equipo_se_avisa(client, auth, equipos):
    equipos(3, grupos=["A", "A", "B"])
    plan = _preview(client, auth)
    assert plan["partidos"] == []
    assert "grupo B tiene un solo equipo" in plan["errores"][0]


def test_no_pisa_partidos_reales_ya_programados(client, auth, equipos, app):
    from app.extensions import db
    from app.models import Equipo, Partido

    equipos(2)
    with app.app_context():
        a = Equipo(nombre="Otro Uno", categoria="INFANTIL_FEMENINO")
        b = Equipo(nombre="Otro Dos", categoria="INFANTIL_FEMENINO")
        db.session.add_all([a, b])
        db.session.flush()
        db.session.add(Partido(
            equipo_local_id=a.id, equipo_visitante_id=b.id, fecha=date(2026, 12, 16),
            hora=time(8, 30), cancha="Coliseo", categoria="INFANTIL_FEMENINO", fase="GRUPOS",
        ))
        db.session.commit()
    plan = _preview(client, auth, canchas=["Coliseo"])
    # 08:00 y 09:10 se cruzan con el de las 08:30 (partidos de 70 min): 10:20.
    assert [(p["fecha"], p["hora"]) for p in plan["partidos"]] == [("2026-12-16", "10:20")]


def test_si_no_cabe_avisa_y_no_deja_generar(client, auth, equipos, app):
    equipos(4)
    plan = _preview(client, auth, hasta="2026-12-17")
    assert len(plan["sin_lugar"]) == 2  # la jornada 3 no tiene día
    assert "no caben" in plan["avisos"][0]
    r = client.post(f"{API}/fixture/generar", headers=auth, json=_config(hasta="2026-12-17"))
    assert r.status_code == 409
    assert _contar_partidos(app) == 0


def test_dias_sin_partidos_se_saltan(client, auth, equipos):
    equipos(4)
    plan = _preview(client, auth, dias_sin_partidos=["2026-12-17"])
    assert "2026-12-17" not in {p["fecha"] for p in plan["partidos"]}


def test_generar_guarda_lo_mismo_que_la_vista_previa(client, auth, equipos, app):
    from app.models import Partido

    equipos(4)
    plan = _preview(client, auth)
    r = client.post(f"{API}/fixture/generar", headers=auth, json=_config())
    assert r.status_code == 201, r.get_json()
    assert r.get_json()["data"]["creados"] == 6
    with app.app_context():
        guardados = Partido.query.order_by(Partido.fecha, Partido.hora).all()
        assert all(p.fase == "GRUPOS" and p.estado.value == "PROGRAMADO" for p in guardados)
        assert all(p.duracion_tiempo == 25 and p.origen is None for p in guardados)
        assert sorted(
            (p.fecha.isoformat(), p.hora.strftime("%H:%M"), p.cancha, p.equipo_local_id, p.equipo_visitante_id)
            for p in guardados
        ) == sorted(
            (p["fecha"], p["hora"], p["cancha"], p["local"]["id"], p["visitante"]["id"])
            for p in plan["partidos"]
        )

    # Segunda vez: la categoría ya tiene fixture.
    r = client.post(f"{API}/fixture/generar", headers=auth, json=_config())
    assert r.status_code == 422
    assert "ya tiene fixture" in r.get_json()["error"]["details"]["fixture"]
    estado = client.get(f"{API}/fixture", headers=auth).get_json()["data"]
    assert next(c for c in estado["categorias"] if c["categoria"] == CAT)["partidos_grupos"] == 6


def test_grupos_se_guardan_y_se_bloquean_con_fixture(client, auth, equipos, app):
    ids = equipos(4)
    r = client.put(
        f"{API}/fixture/grupos", headers=auth,
        json={"categoria": CAT, "grupos": [{"equipo_id": i, "grupo": g} for i, g in zip(ids, "aabb")]},
    )
    assert r.status_code == 200, r.get_json()
    cat = next(c for c in r.get_json()["data"]["categorias"] if c["categoria"] == CAT)
    assert [e["grupo"] for e in cat["equipos"]] == ["A", "A", "B", "B"]

    malo = client.put(f"{API}/fixture/grupos", headers=auth,
                      json={"categoria": CAT, "grupos": [{"equipo_id": ids[0], "grupo": "Z"}]})
    assert malo.status_code == 422
    ajeno = client.put(f"{API}/fixture/grupos", headers=auth,
                       json={"categoria": "INFANTIL_FEMENINO", "grupos": [{"equipo_id": ids[0], "grupo": "A"}]})
    assert ajeno.status_code == 422

    assert client.post(f"{API}/fixture/generar", headers=auth, json=_config()).status_code == 201
    r = client.put(f"{API}/fixture/grupos", headers=auth,
                   json={"categoria": CAT, "grupos": [{"equipo_id": ids[0], "grupo": "B"}]})
    assert r.status_code == 409


def test_borrar_fixture_sin_jugar_y_no_si_ya_hay_actas(client, auth, equipos, app):
    from app.extensions import db
    from app.models import Partido

    equipos(4)
    client.post(f"{API}/fixture/generar", headers=auth, json=_config())
    r = client.delete(f"{API}/fixture?categoria={CAT}", headers=auth)
    assert r.status_code == 200 and r.get_json()["data"]["borrados"] == 6
    assert _contar_partidos(app) == 0

    client.post(f"{API}/fixture/generar", headers=auth, json=_config())
    with app.app_context():
        p = Partido.query.first()
        p.estado = "EN_CURSO"
        db.session.commit()
    r = client.delete(f"{API}/fixture?categoria={CAT}", headers=auth)
    assert r.status_code == 409
    assert _contar_partidos(app) == 6


@pytest.mark.parametrize(
    "over, campo",
    [
        ({"hasta": "2026-12-10"}, "hasta"),
        ({"canchas": ["  "]}, "canchas"),
        ({"minutos_por_partido": 40, "duracion_tiempo": 25}, "minutos_por_partido"),
        ({"categorias": ["NADA"]}, "categorias"),
        ({"hora_fin": "07:00"}, "hora_fin"),
    ],
)
def test_configuracion_invalida(client, auth, over, campo):
    r = client.post(f"{API}/fixture/previsualizar", headers=auth, json=_config(**over))
    assert r.status_code == 422
    assert campo in r.get_json()["error"]["details"]


def test_organizador_puede_y_otros_roles_no(client, auth, equipos):
    equipos(2)
    org = _cuenta(client, auth, "ORGANIZADOR")
    assert client.post(f"{API}/fixture/previsualizar", headers=org, json=_config()).status_code == 200
    for rol in ("DELEGADO", "ESTADISTICAS"):
        h = _cuenta(client, auth, rol)
        assert client.get(f"{API}/fixture", headers=h).status_code == 403
        assert client.post(f"{API}/fixture/generar", headers=h, json=_config()).status_code == 403
    assert client.get(f"{API}/fixture").status_code == 401


# --- Calendario editable: intercambiar dos partidos (2026-11-27) ------------------


def _generado(client, auth, equipos):
    equipos(4)
    r = client.post(f"{API}/fixture/generar", headers=auth, json=_config())
    assert r.status_code == 201, r.get_json()
    return sorted(client.get(f"{API}/partidos", headers=auth).get_json()["data"], key=lambda p: (p["fecha"], p["hora"], p["cancha"]))


def test_intercambiar_dos_partidos_cambia_dia_hora_y_cancha(client, auth, equipos):
    partidos = _generado(client, auth, equipos)
    a, b = partidos[0], partidos[-1]
    r = client.post(f"{API}/fixture/intercambiar", headers=auth, json={"a": a["id"], "b": b["id"]})
    assert r.status_code == 200, r.get_json()
    nuevo = {p["id"]: p for p in client.get(f"{API}/partidos", headers=auth).get_json()["data"]}
    assert (nuevo[a["id"]]["fecha"], nuevo[a["id"]]["hora"], nuevo[a["id"]]["cancha"]) == (b["fecha"], b["hora"], b["cancha"])
    assert (nuevo[b["id"]]["fecha"], nuevo[b["id"]]["hora"], nuevo[b["id"]]["cancha"]) == (a["fecha"], a["hora"], a["cancha"])
    # Los equipos no cambian: solo el lugar en el calendario.
    assert nuevo[a["id"]]["equipo_local_id"] == a["equipo_local_id"]


def test_intercambiar_solo_partidos_sin_empezar(client, auth, equipos, app):
    partidos = _generado(client, auth, equipos)
    a, b = partidos[0], partidos[1]
    from app.extensions import db
    from app.models import Partido

    with app.app_context():
        db.session.get(Partido, a["id"]).estado = "EN_CURSO"
        db.session.commit()
    r = client.post(f"{API}/fixture/intercambiar", headers=auth, json={"a": a["id"], "b": b["id"]})
    assert r.status_code == 409 and "no han empezado" in r.get_json()["error"]["message"]
    assert client.post(f"{API}/fixture/intercambiar", headers=auth, json={"a": b["id"], "b": b["id"]}).status_code == 422
    assert client.post(f"{API}/fixture/intercambiar", headers=auth, json={"a": b["id"], "b": 999999}).status_code == 404
    assert client.post(f"{API}/fixture/intercambiar", headers=auth, json={"a": b["id"]}).status_code == 422
