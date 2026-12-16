"""Matriz completa de permisos (revisión de roles, 2026-11-27).

Cada función de la API × cada rol: lo que un rol DEBE poder hacer pasa el
control de acceso, y lo que no, se bloquea (401 sin sesión, 403 con otro rol).

Dos candados para que no se pase nada:
1. Si alguien agrega una función nueva a la API y no la pone aquí, este test
   falla: hay que decidir explícitamente quién puede usarla.
2. Se prueba con ids que no existen (999999) y cuerpos vacíos: así se mide solo
   el permiso, sin crear ni borrar nada. Un 404 o un 422 cuenta como «pasó el
   control de acceso».

Además: que los datos privados (documentos, fechas de nacimiento, teléfonos,
usuarios) nunca salgan por las rutas públicas, y que un entrenador no vea lo
de otro.
"""

import io
import json

import pytest
from PIL import Image

from app.utils import rate_limit

API = "/api/v1"
CLAVE = "clave-segura-1"
ROLES = ["ANONIMO", "ADMIN", "ORGANIZADOR", "PLANILLERO", "DELEGADO", "ESTADISTICAS"]

# Quién debe poder usar cada cosa.
PUB = set(ROLES)                                  # cualquiera, sin sesión
LOG = set(ROLES) - {"ANONIMO"}                    # cualquiera con sesión
GES = {"ADMIN", "ORGANIZADOR"}                    # gestión del torneo
PLA = GES | {"PLANILLERO"}                        # planilla del partido
ADM = {"ADMIN"}                                   # cuentas y reabrir actas
INS = GES | {"DELEGADO"}                          # inscripción (el entrenador, solo las suyas)
REP = GES | {"ESTADISTICAS"}                      # reportes
ACT = PLA | {"ESTADISTICAS"}                      # acta (Estadísticas: terminadas o reabiertas)
# Corregir el acta: la mesa y Estadísticas (esta solo en actas reabiertas; el
# servicio lo hace cumplir, lo prueba test_verificacion.py).
COR = PLA | {"ESTADISTICAS"}

N = 999999  # id que no existe: mide el permiso sin tocar datos

MATRIZ = {
    ("GET", "/agenda/actividades"): PUB,
    ("POST", "/agenda/actividades"): GES,
    ("PUT", "/agenda/actividades/<int:actividad_id>"): GES,
    ("DELETE", "/agenda/actividades/<int:actividad_id>"): GES,
    ("GET", "/arbitros"): PUB,  # los nombres de los árbitros salen en el detalle público
    ("POST", "/arbitros"): GES,
    ("PUT", "/arbitros/<int:arbitro_id>"): GES,
    ("DELETE", "/arbitros/<int:arbitro_id>"): GES,
    ("POST", "/auth/login"): PUB,
    ("GET", "/equipos"): PUB,
    ("GET", "/equipos/elegibles"): PUB,
    ("GET", "/equipos/<int:equipo_id>"): PUB,
    ("POST", "/equipos"): GES,
    ("PUT", "/equipos/<int:equipo_id>"): GES,
    ("DELETE", "/equipos/<int:equipo_id>"): GES,
    ("GET", "/estadisticas/goleadores"): PUB,
    ("GET", "/estadisticas/posiciones"): PUB,
    ("GET", "/estadisticas/resumen"): PUB,
    ("GET", "/eventos"): PUB,  # el público no ve los de partidos en curso (lo prueba otro test)
    ("POST", "/eventos"): COR,
    ("DELETE", "/eventos/<int:evento_id>"): COR,
    ("POST", "/eventos/deshacer"): COR,
    ("GET", "/fixture"): GES,
    ("PUT", "/fixture/grupos"): GES,
    ("POST", "/fixture/previsualizar"): GES,
    ("POST", "/fixture/generar"): GES,
    ("DELETE", "/fixture"): GES,
    ("POST", "/fixture/intercambiar"): GES,
    ("GET", "/galeria"): PUB,
    ("GET", "/galeria/anios"): PUB,
    ("POST", "/galeria"): GES,
    ("PUT", "/galeria/<int:foto_id>"): GES,
    ("DELETE", "/galeria/<int:foto_id>"): GES,
    ("GET", "/health"): PUB,
    ("GET", "/health/db"): PUB,
    ("GET", "/importar/plantilla"): GES,
    ("POST", "/importar"): GES,
    ("GET", "/inscripcion/estado"): PUB,
    ("POST", "/inscripcion/registro"): PUB,
    ("GET", "/inscripcion/config"): GES,
    ("PUT", "/inscripcion/config"): GES,
    ("GET", "/inscripcion/entrenadores"): GES,
    ("POST", "/inscripcion/entrenadores"): GES,  # solo cuentas de entrenador (plan B)
    ("PUT", "/inscripcion/entrenadores/<int:usuario_id>/clave"): GES,  # solo entrenadores
    ("GET", "/sitio"): PUB,
    ("PUT", "/sitio"): ADM,
    ("GET", "/fixture/ajustes"): GES,
    ("PUT", "/fixture/ajustes"): GES,
    ("GET", "/inscripciones"): INS,
    ("POST", "/inscripciones"): INS,
    ("GET", "/inscripciones/<int:inscripcion_id>"): INS,
    ("PUT", "/inscripciones/<int:inscripcion_id>"): INS,
    ("DELETE", "/inscripciones/<int:inscripcion_id>"): INS,
    ("POST", "/inscripciones/<int:inscripcion_id>/enviar"): INS,
    ("POST", "/inscripciones/<int:inscripcion_id>/personas"): INS,
    ("PUT", "/inscripciones/<int:inscripcion_id>/personas/<int:persona_id>"): INS,
    ("DELETE", "/inscripciones/<int:inscripcion_id>/personas/<int:persona_id>"): INS,
    ("GET", "/inscripciones/<int:inscripcion_id>/personas/<int:persona_id>/fotos/<tipo>"): INS,
    ("PUT", "/inscripciones/<int:inscripcion_id>/personas/<int:persona_id>/fotos/<tipo>"): INS,
    ("GET", "/inscripciones/<int:inscripcion_id>/camisetas"): INS,
    ("PUT", "/inscripciones/<int:inscripcion_id>/camisetas"): INS,
    ("POST", "/inscripciones/<int:inscripcion_id>/observar"): GES,
    ("POST", "/inscripciones/<int:inscripcion_id>/aprobar"): GES,
    ("GET", "/jugadores"): PUB,
    ("GET", "/jugadores/<int:jugador_id>"): PUB,
    ("POST", "/jugadores"): GES,
    ("PUT", "/jugadores/<int:jugador_id>"): GES,
    ("DELETE", "/jugadores/<int:jugador_id>"): GES,
    ("GET", "/partidos"): PUB,
    ("GET", "/partidos/<int:partido_id>"): PUB,
    ("GET", "/partidos/<int:partido_id>/detalle"): PUB,
    ("POST", "/partidos"): GES,
    ("PUT", "/partidos/<int:partido_id>"): GES,
    ("DELETE", "/partidos/<int:partido_id>"): GES,
    ("GET", "/partidos/<int:partido_id>/acta"): ACT,
    ("POST", "/partidos/<int:partido_id>/arbitros"): COR,
    ("POST", "/partidos/<int:partido_id>/iniciar"): PLA,
    ("POST", "/partidos/<int:partido_id>/fin-primer-tiempo"): PLA,
    ("POST", "/partidos/<int:partido_id>/iniciar-segundo-tiempo"): PLA,
    ("POST", "/partidos/<int:partido_id>/finalizar"): COR,
    ("POST", "/partidos/<int:partido_id>/planilleros"): GES,
    ("POST", "/partidos/<int:partido_id>/reabrir"): ADM | {"ESTADISTICAS"},
    ("GET", "/partidos/verificacion"): REP,
    ("POST", "/partidos/<int:partido_id>/verificacion"): REP,
    ("PUT", "/partidos/<int:partido_id>/camisetas"): COR,  # la mesa pone números a los «s/n»
    ("GET", "/planilleros"): GES,  # para asignar la mesa; manejarlos es solo del admin
    ("POST", "/planilleros"): ADM,
    ("PUT", "/planilleros/<int:planillero_id>"): ADM,
    ("DELETE", "/planilleros/<int:planillero_id>"): ADM,
    ("GET", "/protected/me"): LOG,
    ("GET", "/reportes/torneo.xlsx"): REP,
    ("POST", "/tiempos-muertos"): COR,
    ("DELETE", "/tiempos-muertos/<int:tm_id>"): COR,
    ("GET", "/transmisiones"): PUB,
    ("POST", "/transmisiones"): GES,
    ("PUT", "/transmisiones/<int:transmision_id>"): GES,
    ("DELETE", "/transmisiones/<int:transmision_id>"): GES,
    ("GET", "/usuarios"): ADM,
    ("POST", "/usuarios"): ADM,
    ("PUT", "/usuarios/<int:usuario_id>"): ADM,
    ("DELETE", "/usuarios/<int:usuario_id>"): ADM,
}


def _url(regla):
    url = regla
    for nombre in ("actividad_id", "arbitro_id", "equipo_id", "evento_id", "foto_id", "inscripcion_id",
                   "persona_id", "jugador_id", "partido_id", "planillero_id",
                   "transmision_id", "usuario_id", "tm_id"):
        url = url.replace(f"<int:{nombre}>", str(N))
    return API + url.replace("<tipo>", "cara")


def _bearer(token):
    return {"Authorization": f"Bearer {token}"}


def _login(client, usuario, clave=CLAVE):
    r = client.post(f"{API}/auth/login", json={"username": usuario, "password": clave})
    assert r.status_code == 200, r.get_json()
    return _bearer(r.get_json()["access_token"])


@pytest.fixture()
def sesiones(app, client, auth):
    """Un usuario de cada rol, con su sesión."""
    from app.extensions import db
    from app.models import Planillero

    rate_limit.reiniciar()
    for usuario, rol in (("orga", "ORGANIZADOR"), ("profe@gmail.com", "DELEGADO"),
                         ("otro@gmail.com", "DELEGADO"), ("estad", "ESTADISTICAS")):
        r = client.post(f"{API}/usuarios", headers=auth,
                        json={"nombre": "Nombre Prueba", "username": usuario, "password": CLAVE, "rol": rol})
        assert r.status_code == 201, r.get_json()
    with app.app_context():
        p = Planillero(nombre="Plani Uno", username="plani")
        p.set_password(CLAVE)
        db.session.add(p)
        db.session.commit()
    s = {
        "ANONIMO": {},
        "ADMIN": auth,
        "ORGANIZADOR": _login(client, "orga"),
        "PLANILLERO": _login(client, "plani"),
        "DELEGADO": _login(client, "profe@gmail.com"),
        "ESTADISTICAS": _login(client, "estad"),
        "OTRO_DELEGADO": _login(client, "otro@gmail.com"),
    }
    rate_limit.reiniciar()
    return s


def test_cada_funcion_de_la_api_tiene_permisos_decididos(app):
    """Si se agrega una función a la API, hay que decidir aquí quién la usa."""
    reales = {
        (m, r.rule[len(API):])
        for r in app.url_map.iter_rules()
        if r.rule.startswith(API)
        for m in r.methods - {"HEAD", "OPTIONS"}
    }
    sin_decidir = sorted(reales - set(MATRIZ))
    sobrantes = sorted(set(MATRIZ) - reales)
    assert not sin_decidir, f"Funciones sin permisos decididos en MATRIZ: {sin_decidir}"
    assert not sobrantes, f"En MATRIZ pero ya no existen: {sobrantes}"


def test_matriz_de_permisos(client, sesiones):
    errores = []
    for (metodo, regla), permitidos in sorted(MATRIZ.items()):
        url = _url(regla)
        for rol in ROLES:
            rate_limit.reiniciar()  # login y registro tienen freno por IP
            kwargs = {"headers": sesiones[rol]}
            if metodo in ("POST", "PUT"):
                kwargs["json"] = {}
            r = client.open(url, method=metodo, **kwargs)
            bloqueado = r.status_code in (401, 403)
            if rol in permitidos and bloqueado:
                errores.append(f"{rol} NO puede {metodo} {regla} ({r.status_code}) y debería")
            if rol not in permitidos and not bloqueado:
                errores.append(f"{rol} SÍ puede {metodo} {regla} ({r.status_code}) y no debería")
            if r.status_code >= 500:
                errores.append(f"{rol} {metodo} {regla} da error interno ({r.status_code})")
    assert not errores, "\n".join(errores)


# --- Datos privados y lo de cada quien -------------------------------------------


def _jpeg():
    buf = io.BytesIO()
    Image.new("RGB", (1200, 900), (30, 90, 160)).save(buf, "JPEG")
    return buf.getvalue()


@pytest.fixture()
def torneo_con_inscripcion(client, auth, sesiones):
    """Inscripción del entrenador con 7 jugadores, enviada y aprobada."""
    assert client.put(f"{API}/inscripcion/config", headers=auth,
                      json={"abiertas": True, "codigo": "MHC2026"}).status_code == 200
    profe = sesiones["DELEGADO"]
    iid = client.post(f"{API}/inscripciones", headers=profe,
                      json={"nombre_equipo": "Halcones", "categoria": "CADETE_MASCULINO"}).get_json()["data"]["id"]
    personas = [
        {"tipo": "JUGADOR", "nombre": f"Jugador {'ABCDEFG'[n]}", "tipo_documento": "TI",
         "numero_documento": f"5550{n}12345", "fecha_nacimiento": "2011-05-20", "numero_camiseta": n + 1}
        for n in range(7)
    ] + [{"tipo": "ENTRENADOR", "nombre": "Luis Pérez", "tipo_documento": "CC",
          "numero_documento": "77712345", "fecha_nacimiento": "1985-01-02"}]
    pids = []
    for data in personas:
        r = client.post(f"{API}/inscripciones/{iid}/personas", headers=profe, json=data)
        assert r.status_code == 201, r.get_json()
        pid = r.get_json()["data"]["id"]
        pids.append(pid)
        for tipo in ("cara", "documento", "reverso"):
            r = client.put(f"{API}/inscripciones/{iid}/personas/{pid}/fotos/{tipo}", headers=profe,
                           data={"foto": (io.BytesIO(_jpeg()), "f.jpg")}, content_type="multipart/form-data")
            assert r.status_code == 200, r.get_json()
    assert client.post(f"{API}/inscripciones/{iid}/enviar", headers=profe,
                       json={"acepta_politica": True}).status_code == 200
    r = client.post(f"{API}/inscripciones/{iid}/aprobar", headers=auth, json={})
    assert r.status_code == 200, r.get_json()
    return {"iid": iid, "pid": pids[0], "equipo_id": r.get_json()["data"]["equipo_id"]}


PRIVADOS = ("numero_documento", "fecha_nacimiento", "telefono", "password", "foto_cara_key",
            "foto_documento_key", "correo", "5550012345", "77712345", "+57", "username", "\"plani\"", "\"plani2\"")


def test_lo_publico_no_muestra_datos_privados(client, auth, torneo_con_inscripcion):
    eid = torneo_con_inscripcion["equipo_id"]
    # Un partido del equipo, para revisar también las rutas de partidos.
    rival = client.post(f"{API}/equipos", headers=auth, json={"nombre": "Rival", "categoria": "CADETE_MASCULINO", "grupo": "A"}).get_json()["data"]["id"]
    r = client.post(f"{API}/partidos", headers=auth, json={
        "equipo_local_id": eid, "equipo_visitante_id": rival, "fecha": "2026-12-16", "hora": "08:00",
        "cancha": "Coliseo", "categoria": "CADETE_MASCULINO", "grupo": "A", "fase": "GRUPOS"})
    assert r.status_code == 201 and r.get_json()["data"]["id"] == 1, r.get_json()
    # Con mesa asignada: el público no debe ver los usuarios de los planilleros.
    from app.extensions import db
    from app.models import Planillero
    with client.application.app_context():
        otro = Planillero(nombre="Plani Dos", username="plani2")
        otro.set_password(CLAVE)
        db.session.add(otro)
        db.session.commit()
        ids = [p.id for p in Planillero.query.order_by(Planillero.id).all()]
    r = client.post(f"{API}/partidos/1/planilleros", headers=auth, json={"planilleros": [
        {"planillero_id": ids[0], "rol": "ANOTADOR"}, {"planillero_id": ids[1], "rol": "CRONOMETRISTA"}]})
    assert r.status_code == 200, r.get_json()
    jugadores = client.get(f"{API}/jugadores?equipo_id={eid}").get_json()["data"]
    assert len(jugadores) == 7
    for url in [f"{API}/equipos", f"{API}/equipos/{eid}", f"{API}/jugadores",
                f"{API}/jugadores?equipo_id={eid}", f"{API}/jugadores/{jugadores[0]['id']}",
                f"{API}/estadisticas/goleadores", f"{API}/estadisticas/posiciones",
                f"{API}/estadisticas/resumen", f"{API}/partidos", f"{API}/arbitros",
                f"{API}/inscripcion/estado", f"{API}/equipos/elegibles?categoria=CADETE_MASCULINO",
                f"{API}/partidos/1", f"{API}/partidos/1/detalle", f"{API}/eventos?partido_id=1",
                f"{API}/agenda/actividades", f"{API}/transmisiones", f"{API}/galeria"]:
        r = client.get(url)
        assert r.status_code == 200, url
        texto = json.dumps(r.get_json(), ensure_ascii=False)
        filtrados = [p for p in PRIVADOS if p in texto]
        assert not filtrados, f"{url} muestra {filtrados}"


def test_un_entrenador_no_ve_ni_toca_lo_de_otro(client, sesiones, torneo_con_inscripcion):
    otro = sesiones["OTRO_DELEGADO"]
    iid, pid = torneo_con_inscripcion["iid"], torneo_con_inscripcion["pid"]
    assert client.get(f"{API}/inscripciones", headers=otro).get_json()["data"] == []
    for metodo, url, cuerpo in [
        ("GET", f"/inscripciones/{iid}", None),
        ("PUT", f"/inscripciones/{iid}", {"nombre_equipo": "Robado"}),
        ("DELETE", f"/inscripciones/{iid}", None),
        ("GET", f"/inscripciones/{iid}/personas/{pid}/fotos/cara", None),
        ("GET", f"/inscripciones/{iid}/personas/{pid}/fotos/documento", None),
        ("GET", f"/inscripciones/{iid}/camisetas", None),
        ("PUT", f"/inscripciones/{iid}/camisetas", {"jugadores": [{"id": 1, "numero_camiseta": 50}]}),
    ]:
        r = client.open(API + url, method=metodo, headers=otro, json=cuerpo)
        assert r.status_code == 404, f"{metodo} {url}: {r.status_code}"


def test_las_fotos_privadas_solo_para_el_dueno_y_la_gestion(client, sesiones, torneo_con_inscripcion):
    iid, pid = torneo_con_inscripcion["iid"], torneo_con_inscripcion["pid"]
    url = f"{API}/inscripciones/{iid}/personas/{pid}/fotos/documento"
    for rol in ("DELEGADO", "ADMIN", "ORGANIZADOR"):
        r = client.get(url, headers=sesiones[rol])
        assert r.status_code == 200 and r.mimetype == "image/jpeg", rol
        assert "no-store" in r.headers.get("Cache-Control", ""), rol
    for rol in ("ANONIMO", "PLANILLERO", "ESTADISTICAS"):
        assert client.get(url, headers=sesiones[rol]).status_code in (401, 403), rol


def test_estadisticas_y_planillero_no_ven_las_inscripciones(client, sesiones, torneo_con_inscripcion):
    iid = torneo_con_inscripcion["iid"]
    for rol in ("PLANILLERO", "ESTADISTICAS"):
        assert client.get(f"{API}/inscripciones/{iid}", headers=sesiones[rol]).status_code == 403
        assert client.get(f"{API}/inscripcion/entrenadores", headers=sesiones[rol]).status_code == 403


def test_el_organizador_crea_solo_cuentas_de_entrenador(client, sesiones):
    orga = sesiones["ORGANIZADOR"]
    datos = {"nombre": "Marta Ríos", "correo": "Marta@Gmail.com", "telefono": "+57 311 222 3344",
             "password": "clave-temporal-1"}
    r = client.post(f"{API}/inscripcion/entrenadores", headers=orga, json=datos)
    assert r.status_code == 201, r.get_json()
    cuenta = r.get_json()["data"]
    assert cuenta["correo"] == "marta@gmail.com" and cuenta["telefono"] == "+573112223344"
    # Entra con su correo y es ENTRENADOR, aunque mande otro rol en el cuerpo.
    r = client.post(f"{API}/auth/login", json={"username": "marta@gmail.com", "password": "clave-temporal-1"})
    assert r.status_code == 200 and r.get_json()["role"] == "DELEGADO"
    r = client.post(f"{API}/inscripcion/entrenadores", headers=orga, json={**datos, "correo": "x@gmail.com", "rol": "ADMIN"})
    assert r.status_code == 201
    r = client.post(f"{API}/auth/login", json={"username": "x@gmail.com", "password": "clave-temporal-1"})
    assert r.get_json()["role"] == "DELEGADO"
    # Correo repetido, teléfono sin +, y por /usuarios sigue sin poder crear nada.
    assert client.post(f"{API}/inscripcion/entrenadores", headers=orga, json=datos).status_code == 409
    r = client.post(f"{API}/inscripcion/entrenadores", headers=orga, json={**datos, "correo": "y@gmail.com", "telefono": "3112223344"})
    assert r.status_code == 422 and "telefono" in r.get_json()["error"]["details"]
    r = client.post(f"{API}/usuarios", headers=orga, json={"nombre": "Otro Orga", "username": "o2", "password": CLAVE, "rol": "ORGANIZADOR"})
    assert r.status_code == 403

