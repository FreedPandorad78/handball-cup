"""Inscripción de equipos por los entrenadores (fase B).

Cubre: abrir/cerrar con código, registro del entrenador, quién ve qué,
reglas del equipo (16 jugadores, 2 asistentes, 1 entrenador, camiseta y
documento únicos), fotos privadas y el envío.
"""

import io
import json
from datetime import date, timedelta

import pytest
from PIL import Image

from app.utils import rate_limit

CLAVE = "clave-segura-1"
CODIGO = "MHC2026"
API = "/api/v1"


@pytest.fixture(autouse=True)
def _sin_freno():
    rate_limit.reiniciar()
    yield
    rate_limit.reiniciar()


@pytest.fixture(autouse=True)
def _carpeta_propia(app, tmp_path):
    """Cada test con su carpeta de fotos: los ids se reinician en cada test y
    sin esto los archivos de uno aparecían en la carpeta del siguiente."""
    from app.services.almacen import AlmacenLocal

    app.extensions["almacen"] = AlmacenLocal(tmp_path / "archivos")


def _bearer(token):
    return {"Authorization": f"Bearer {token}"}


def _abrir(client, auth, codigo=CODIGO):
    r = client.put(f"{API}/inscripcion/config", headers=auth, json={"abiertas": True, "codigo": codigo})
    assert r.status_code == 200, r.get_json()


def _registro(client, correo="profe@gmail.com", **cambios):
    payload = {
        "nombre": "Luis Pérez",
        "telefono": "+57 300 123 4567",
        "correo": correo,
        "password": CLAVE,
        "codigo": CODIGO,
        "acepta_politica": True,
    }
    payload.update(cambios)
    return client.post(f"{API}/inscripcion/registro", json=payload)


def _entrenador(client, correo="profe@gmail.com"):
    r = _registro(client, correo=correo)
    assert r.status_code == 201, r.get_json()
    return _bearer(r.get_json()["data"]["access_token"])


def _foto(ancho=1200, alto=900, formato="JPEG", color=(30, 90, 160), exif=None):
    buf = io.BytesIO()
    imagen = Image.new("RGBA" if formato == "PNG" else "RGB", (ancho, alto), color)
    kwargs = {"exif": exif} if exif is not None else {}
    imagen.save(buf, format=formato, **kwargs)
    return buf.getvalue()


def _subir(client, h, iid, pid, tipo="cara", contenido=None):
    return client.put(
        f"{API}/inscripciones/{iid}/personas/{pid}/fotos/{tipo}",
        headers=h,
        data={"foto": (io.BytesIO(contenido or _foto()), "foto.jpg")},
        content_type="multipart/form-data",
    )


def _nombre(numero):
    """Nombre válido (sin números) y distinto por jugador: 1 -> «Jugador B»."""
    return "Jugador " + "".join(chr(ord("A") + int(d)) for d in str(numero)).capitalize()


def _persona(numero, tipo="JUGADOR", **cambios):
    data = {
        "tipo": tipo,
        "nombre": _nombre(numero),
        "tipo_documento": "TI",
        "numero_documento": f"10{numero:06d}",
        "fecha_nacimiento": "2011-05-20",
    }
    if tipo == "JUGADOR":
        data["numero_camiseta"] = numero
    data.update(cambios)
    return data


def _crear(client, h, nombre="Corazonista A", categoria="CADETE_MASCULINO"):
    r = client.post(f"{API}/inscripciones", headers=h, json={"nombre_equipo": nombre, "categoria": categoria})
    assert r.status_code == 201, r.get_json()
    return r.get_json()["data"]["id"]


def _agregar(client, h, iid, data):
    return client.post(f"{API}/inscripciones/{iid}/personas", headers=h, json=data)


def _equipo_completo(client, h, iid, jugadores=7):
    """Inscripción lista para enviar: N jugadores + entrenador, con fotos."""
    personas = [_persona(n) for n in range(1, jugadores + 1)]
    personas.append(_persona(99, tipo="ENTRENADOR", nombre="Luis Pérez", tipo_documento="CC"))
    for data in personas:
        r = _agregar(client, h, iid, data)
        assert r.status_code == 201, r.get_json()
        pid = r.get_json()["data"]["id"]
        assert _subir(client, h, iid, pid, "cara").status_code == 200
        assert _subir(client, h, iid, pid, "documento").status_code == 200
        if r.get_json()["data"]["pide_reverso"]:
            assert _subir(client, h, iid, pid, "reverso").status_code == 200


@pytest.fixture()
def abiertas(client, auth):
    _abrir(client, auth)


@pytest.fixture()
def profe(client, abiertas):
    return _entrenador(client)


@pytest.fixture()
def almacen(app):
    return app.extensions["almacen"]


# --- Configuración y estado público ------------------------------------------


def test_cerradas_por_defecto_y_sin_exponer_el_codigo(client, auth):
    assert client.get(f"{API}/inscripcion/estado").get_json()["data"]["abiertas"] is False
    _abrir(client, auth)
    publico = client.get(f"{API}/inscripcion/estado").get_json()["data"]
    assert publico["abiertas"] is True
    assert "codigo" not in publico
    assert client.get(f"{API}/inscripcion/config", headers=auth).get_json()["data"]["codigo"] == CODIGO


def test_no_se_abre_sin_codigo(client, auth):
    r = client.put(f"{API}/inscripcion/config", headers=auth, json={"abiertas": True})
    assert r.status_code == 422
    assert "codigo" in r.get_json()["error"]["details"]


def test_solo_la_gestion_maneja_la_configuracion(client, auth, profe):
    assert client.get(f"{API}/inscripcion/config").status_code == 401
    assert client.put(f"{API}/inscripcion/config", headers=profe, json={"abiertas": False}).status_code == 403
    client.post(f"{API}/usuarios", headers=auth, json={"nombre": "Orga", "username": "orga", "password": CLAVE, "rol": "ORGANIZADOR"})
    orga = _bearer(client.post(f"{API}/auth/login", json={"username": "orga", "password": CLAVE}).get_json()["access_token"])
    assert client.put(f"{API}/inscripcion/config", headers=orga, json={"abiertas": False}).status_code == 200


# --- Registro del entrenador ----------------------------------------------------


def test_registro_con_inscripciones_cerradas(client):
    assert _registro(client).status_code == 409


def test_registro_con_codigo_incorrecto(client, abiertas):
    r = _registro(client, codigo="OTRO")
    assert r.status_code == 422
    assert "codigo" in r.get_json()["error"]["details"]


def test_registro_acepta_el_codigo_sin_importar_mayusculas(client, abiertas):
    assert _registro(client, codigo=" mhc2026 ").status_code == 201


def test_registro_crea_entrenador_y_entra_directo(client, abiertas, auth):
    r = _registro(client, correo="Profe@Gmail.com")
    assert r.status_code == 201
    data = r.get_json()["data"]
    assert data["role"] == "DELEGADO"
    me = client.get(f"{API}/protected/me", headers=_bearer(data["access_token"])).get_json()
    assert me == {"identity": "profe@gmail.com", "role": "DELEGADO"}

    # Después entra con su correo, escrito como sea.
    login = client.post(f"{API}/auth/login", json={"username": "PROFE@gmail.com", "password": CLAVE})
    assert login.status_code == 200 and login.get_json()["role"] == "DELEGADO"

    cuenta = client.get(f"{API}/usuarios?rol=DELEGADO", headers=auth).get_json()["data"][0]
    assert cuenta["telefono"] == "+573001234567"


def test_registro_guarda_la_aceptacion_de_la_politica(client, abiertas, app):
    _registro(client)
    from app.models import Usuario
    from app.utils.constants import VERSION_POLITICA_PRIVACIDAD

    with app.app_context():
        u = Usuario.query.filter_by(username="profe@gmail.com").one()
        assert u.politica_version == VERSION_POLITICA_PRIVACIDAD
        assert u.politica_aceptada_at is not None


def test_registro_correo_repetido(client, abiertas):
    _registro(client)
    r = _registro(client, correo="PROFE@gmail.com")
    assert r.status_code == 409
    assert "Ya hay una cuenta con ese correo" in r.get_json()["error"]["message"]


@pytest.mark.parametrize(
    "cambios, campo",
    [
        ({"telefono": "abc"}, "telefono"),
        ({"telefono": "123"}, "telefono"),
        ({"correo": "no-es-correo"}, "correo"),
        ({"password": "corta"}, "password"),
        ({"nombre": "Al"}, "nombre"),
        ({"nombre": "12345 678"}, "nombre"),
        ({"nombre": "Luis"}, "nombre"),
        ({"acepta_politica": False}, "acepta_politica"),
        ({"codigo": ""}, "codigo"),
    ],
)
def test_registro_validaciones(client, abiertas, cambios, campo):
    r = _registro(client, **cambios)
    assert r.status_code == 422
    assert campo in r.get_json()["error"]["details"]


@pytest.mark.parametrize(
    "escrito, guardado",
    [
        ("+57 300 123 4567", "+573001234567"),
        ("0057 300 123 4567", "+573001234567"),
        ("+58 412 123 4567", "+584121234567"),
        ("0058 412 123 4567", "+584121234567"),
        ("+1 (305) 555-0123", "+13055550123"),
    ],
)
def test_registro_telefono_con_indicativo(client, abiertas, auth, escrito, guardado):
    assert _registro(client, telefono=escrito).status_code == 201
    cuenta = client.get(f"{API}/usuarios?rol=DELEGADO", headers=auth).get_json()["data"][0]
    assert cuenta["telefono"] == guardado


@pytest.mark.parametrize(
    "escrito, pide_mas",
    [
        ("300 123 4567", True),  # también el colombiano lleva el +57
        ("57 300 123 4567", True),
        ("412 123 4567", True),  # ¿de qué país es?
        ("98 765 4321", True),
        ("+57 300 123 456", False),  # al colombiano le falta una cifra
        ("+12 34", False),
        ("+58 412 + 123", False),
    ],
)
def test_registro_telefono_extranjero_sin_mas(client, abiertas, escrito, pide_mas):
    r = _registro(client, telefono=escrito)
    assert r.status_code == 422
    mensaje = r.get_json()["error"]["details"]["telefono"]
    assert ("con + y el indicativo del país" in mensaje) == pide_mas


def test_registro_tiene_freno_por_ip(client, abiertas):
    for i in range(rate_limit.MAX_INTENTOS):
        _registro(client, correo=f"p{i}@gmail.com")
    r = _registro(client, correo="otro@gmail.com")
    assert r.status_code == 429


# --- Inscripciones: crear y quién ve qué --------------------------------------


def test_entrenador_crea_inscripcion_en_borrador(client, profe):
    r = client.post(f"{API}/inscripciones", headers=profe, json={"nombre_equipo": " Corazonista   A ", "categoria": "CADETE_MASCULINO"})
    assert r.status_code == 201
    data = r.get_json()["data"]
    assert data["nombre_equipo"] == "Corazonista A"
    assert data["estado"] == "BORRADOR" and data["editable"] is True
    assert data["personas"] == []
    assert any("al menos 7 jugadores" in f for f in data["faltantes"])


def test_no_se_crea_con_inscripciones_cerradas(client, auth, profe):
    client.put(f"{API}/inscripcion/config", headers=auth, json={"abiertas": False})
    r = client.post(f"{API}/inscripciones", headers=profe, json={"nombre_equipo": "Equipo X", "categoria": "CADETE_MASCULINO"})
    assert r.status_code == 409
    assert r.get_json()["error"]["code"] == "INSCRIPCIONES_CERRADAS"


def test_nombre_repetido_en_la_misma_categoria(client, profe):
    _crear(client, profe, "Corazonista A")
    otro = _entrenador(client, "otro@gmail.com")
    r = client.post(f"{API}/inscripciones", headers=otro, json={"nombre_equipo": "corazonísta a", "categoria": "CADETE_MASCULINO"})
    assert r.status_code == 409
    # En otra categoría sí puede llamarse igual.
    r = client.post(f"{API}/inscripciones", headers=otro, json={"nombre_equipo": "Corazonista A", "categoria": "INFANTIL_FEMENINO"})
    assert r.status_code == 201


def test_tope_de_equipos_por_cuenta(client, auth, profe):
    # El tope se cambia desde el panel (antes era una constante del código).
    assert client.put(f"{API}/inscripcion/config", headers=auth, json={"max_inscripciones": 2}).status_code == 200
    _crear(client, profe, "Uno")
    _crear(client, profe, "Dos")
    r = client.post(f"{API}/inscripciones", headers=profe, json={"nombre_equipo": "Tres", "categoria": "CADETE_MASCULINO"})
    assert r.status_code == 409


def test_entrenador_solo_ve_las_suyas(client, profe):
    mia = _crear(client, profe, "Mía")
    otro = _entrenador(client, "otro@gmail.com")
    ajena = _crear(client, otro, "Ajena")

    nombres = [i["nombre_equipo"] for i in client.get(f"{API}/inscripciones", headers=profe).get_json()["data"]]
    assert nombres == ["Mía"]
    # La ajena da 404 en todo: ni confirma que existe.
    assert client.get(f"{API}/inscripciones/{ajena}", headers=profe).status_code == 404
    assert client.put(f"{API}/inscripciones/{ajena}", headers=profe, json={"nombre_equipo": "Robada"}).status_code == 404
    assert client.delete(f"{API}/inscripciones/{ajena}", headers=profe).status_code == 404
    assert _agregar(client, profe, ajena, _persona(1)).status_code == 404
    assert client.get(f"{API}/inscripciones/{mia}", headers=profe).status_code == 200


def test_la_gestion_ve_todas_pero_no_abre_inscripciones(client, auth, profe):
    _crear(client, profe, "Mía")
    todas = client.get(f"{API}/inscripciones", headers=auth).get_json()["data"]
    assert [i["nombre_equipo"] for i in todas] == ["Mía"]
    assert todas[0]["delegado_nombre"] == "Luis Pérez"
    # Para abrir una, la gestión tiene que decir a nombre de qué entrenador.
    r = client.post(f"{API}/inscripciones", headers=auth, json={"nombre_equipo": "Leones", "categoria": "CADETE_MASCULINO"})
    assert r.status_code == 422
    assert "delegado_id" in r.get_json()["error"]["details"]


@pytest.mark.parametrize("rol", ["PLANILLERO", "ESTADISTICAS"])
def test_otros_roles_no_entran(client, auth, profe, rol):
    _crear(client, profe)
    if rol == "PLANILLERO":
        client.post(f"{API}/planilleros", headers=auth, json={"nombre": "P", "username": "plan1", "password": CLAVE})
    else:
        client.post(f"{API}/usuarios", headers=auth, json={"nombre": "E", "username": "plan1", "password": CLAVE, "rol": rol})
    h = _bearer(client.post(f"{API}/auth/login", json={"username": "plan1", "password": CLAVE}).get_json()["access_token"])
    assert client.get(f"{API}/inscripciones", headers=h).status_code == 403


def test_no_se_borra_la_cuenta_de_un_entrenador_con_equipos(client, auth, profe):
    _crear(client, profe)
    cuenta = client.get(f"{API}/usuarios?rol=DELEGADO", headers=auth).get_json()["data"][0]
    r = client.delete(f"{API}/usuarios/{cuenta['id']}", headers=auth)
    assert r.status_code == 409
    assert "Desactiva" in r.get_json()["error"]["message"]


# --- Personas: reglas del equipo ----------------------------------------------


def test_agregar_jugador_normaliza_el_documento(client, profe):
    iid = _crear(client, profe)
    r = _agregar(client, profe, iid, _persona(7, numero_documento="1.020.345-6", nombre="  Ana   Gómez "))
    assert r.status_code == 201
    p = r.get_json()["data"]
    assert p["numero_documento"] == "10203456"
    assert p["nombre"] == "Ana Gómez"
    assert p["edad"] >= 14
    assert p["tiene_foto_cara"] is False


def test_camiseta_repetida(client, profe):
    iid = _crear(client, profe)
    _agregar(client, profe, iid, _persona(7))
    r = _agregar(client, profe, iid, _persona(8, numero_camiseta=7))
    assert r.status_code == 409
    assert "camiseta 7" in r.get_json()["error"]["message"]


def test_documento_repetido_aunque_se_escriba_distinto(client, profe):
    iid = _crear(client, profe)
    _agregar(client, profe, iid, _persona(1, numero_documento="1020345"))
    r = _agregar(client, profe, iid, _persona(2, numero_documento="1.020.345"))
    assert r.status_code == 409
    assert "documento" in r.get_json()["error"]["message"]


def test_maximo_16_jugadores(client, profe):
    iid = _crear(client, profe)
    for n in range(1, 17):
        assert _agregar(client, profe, iid, _persona(n)).status_code == 201
    r = _agregar(client, profe, iid, _persona(17))
    assert r.status_code == 409
    assert "16 jugadores" in r.get_json()["error"]["message"]


def test_maximo_2_asistentes_y_1_entrenador(client, profe):
    iid = _crear(client, profe)
    for n in (91, 92):
        assert _agregar(client, profe, iid, _persona(n, tipo="ASISTENTE")).status_code == 201
    assert _agregar(client, profe, iid, _persona(93, tipo="ASISTENTE")).status_code == 409
    assert _agregar(client, profe, iid, _persona(94, tipo="ENTRENADOR")).status_code == 201
    r = _agregar(client, profe, iid, _persona(95, tipo="ENTRENADOR"))
    assert r.status_code == 409
    assert "entrenador ya está registrado" in r.get_json()["error"]["message"]


@pytest.mark.parametrize(
    "data, campo",
    [
        (_persona(1, numero_camiseta=0), "numero_camiseta"),
        (_persona(1, numero_camiseta=100), "numero_camiseta"),
        (_persona(91, tipo="ASISTENTE", numero_camiseta=5), "numero_camiseta"),
        (_persona(1, fecha_nacimiento=(date.today() + timedelta(days=1)).isoformat()), "fecha_nacimiento"),
        (_persona(1, fecha_nacimiento="1900-01-01"), "fecha_nacimiento"),
        (_persona(1, fecha_nacimiento="20-05-2011"), "fecha_nacimiento"),
        (_persona(1, tipo_documento="DNI"), "tipo_documento"),
        (_persona(1, numero_documento="12"), "numero_documento"),
        (_persona(1, numero_documento="abcdefg"), "numero_documento"),
        (_persona(1, numero_documento="1020A345"), "numero_documento"),
        (_persona(1, tipo_documento="CC", numero_documento="123456789012"), "numero_documento"),
        (_persona(1, tipo_documento="PASAPORTE", numero_documento="ABCDEF"), "numero_documento"),
        (_persona(1, nombre="Juan 2"), "nombre"),
        (_persona(1, nombre="12345678"), "nombre"),
        (_persona(1, nombre="Juan Pérez!"), "nombre"),
        (_persona(1, nombre="Juan"), "nombre"),
        (_persona(1, tipo="CAPITAN"), "tipo"),
    ],
)
def test_validaciones_de_persona(client, profe, data, campo):
    iid = _crear(client, profe)
    r = _agregar(client, profe, iid, data)
    assert r.status_code == 422
    assert campo in r.get_json()["error"]["details"]


@pytest.mark.parametrize(
    "cambios",
    [
        {"nombre": "María José Ñáñez-O'Neill"},
        {"nombre": "Jose\u0301 Pe\u0301rez"},  # tildes como carácter aparte
        {"nombre": "Ana Gómez", "tipo_documento": "PASAPORTE", "numero_documento": "AB123456"},
        {"tipo_documento": "OTRO", "numero_documento": "v-12.345.678"},
        {"tipo_documento": "CC", "numero_documento": "71.234.567"},
    ],
)
def test_nombres_y_documentos_validos(client, profe, cambios):
    iid = _crear(client, profe)
    r = _agregar(client, profe, iid, _persona(1, **cambios))
    assert r.status_code == 201, r.get_json()


def test_editar_tipo_de_documento_revisa_el_numero_guardado(client, profe):
    """Un pasaporte con letras no puede pasar a cédula sin cambiar el número."""
    iid = _crear(client, profe)
    pid = _agregar(
        client, profe, iid, _persona(1, tipo_documento="PASAPORTE", numero_documento="AB123456")
    ).get_json()["data"]["id"]
    url = f"{API}/inscripciones/{iid}/personas/{pid}"
    r = client.put(url, headers=profe, json={"tipo_documento": "CC"})
    assert r.status_code == 422
    assert "solo números" in r.get_json()["error"]["details"]["numero_documento"]
    r = client.put(url, headers=profe, json={"tipo_documento": "CC", "numero_documento": "1.020.345"})
    assert r.status_code == 200
    assert r.get_json()["data"]["numero_documento"] == "1020345"


def test_editar_persona(client, profe):
    iid = _crear(client, profe)
    _agregar(client, profe, iid, _persona(7))
    pid = _agregar(client, profe, iid, _persona(8)).get_json()["data"]["id"]
    url = f"{API}/inscripciones/{iid}/personas/{pid}"

    assert client.put(url, headers=profe, json={"numero_camiseta": 7}).status_code == 409
    r = client.put(url, headers=profe, json={"numero_camiseta": 10, "nombre": "Nuevo Nombre"})
    assert r.status_code == 200
    assert r.get_json()["data"]["numero_camiseta"] == 10
    # Conservar su propia camiseta no choca consigo mismo.
    assert client.put(url, headers=profe, json={"numero_camiseta": 10}).status_code == 200


def test_a_un_asistente_no_se_le_pone_camiseta(client, profe):
    iid = _crear(client, profe)
    pid = _agregar(client, profe, iid, _persona(91, tipo="ASISTENTE")).get_json()["data"]["id"]
    r = client.put(f"{API}/inscripciones/{iid}/personas/{pid}", headers=profe, json={"numero_camiseta": 5})
    assert r.status_code == 422


# --- Fotos ----------------------------------------------------------------------


def test_subir_y_ver_foto(client, profe, almacen):
    iid = _crear(client, profe)
    pid = _agregar(client, profe, iid, _persona(1)).get_json()["data"]["id"]
    r = _subir(client, profe, iid, pid, "cara", _foto(3000, 4000))
    assert r.status_code == 200
    assert r.get_json()["data"]["tiene_foto_cara"] is True

    foto = client.get(f"{API}/inscripciones/{iid}/personas/{pid}/fotos/cara", headers=profe)
    assert foto.status_code == 200
    assert foto.mimetype == "image/jpeg"
    assert "no-store" in foto.headers["Cache-Control"]
    imagen = Image.open(io.BytesIO(foto.data))
    assert imagen.format == "JPEG"
    assert max(imagen.size) == 800  # achicada


def test_la_foto_pierde_los_metadatos_y_el_gps(client, profe):
    exif = Image.Exif()
    exif[0x010F] = "MarcaCelular"  # Make
    exif[0x8825] = {1: "N", 2: (6.0, 15.0, 0.0)}  # GPSInfo
    iid = _crear(client, profe)
    pid = _agregar(client, profe, iid, _persona(1)).get_json()["data"]["id"]
    assert _subir(client, profe, iid, pid, "documento", _foto(exif=exif)).status_code == 200

    foto = client.get(f"{API}/inscripciones/{iid}/personas/{pid}/fotos/documento", headers=profe)
    assert len(Image.open(io.BytesIO(foto.data)).getexif()) == 0


def test_png_con_transparencia_se_acepta(client, profe):
    iid = _crear(client, profe)
    pid = _agregar(client, profe, iid, _persona(1)).get_json()["data"]["id"]
    assert _subir(client, profe, iid, pid, "cara", _foto(formato="PNG", color=(0, 0, 0, 0))).status_code == 200


@pytest.mark.parametrize(
    "contenido, texto",
    [
        (b"esto no es una imagen", "No pudimos leer la foto"),
        (_foto(120, 120), "muy pequeña"),
        (b"", "No llegó ninguna foto"),
    ],
)
def test_fotos_que_no_sirven(client, profe, contenido, texto):
    iid = _crear(client, profe)
    pid = _agregar(client, profe, iid, _persona(1)).get_json()["data"]["id"]
    r = client.put(
        f"{API}/inscripciones/{iid}/personas/{pid}/fotos/cara",
        headers=profe,
        data={"foto": (io.BytesIO(contenido), "x.jpg")},
        content_type="multipart/form-data",
    )
    assert r.status_code == 422
    assert texto in r.get_json()["error"]["details"]["archivo"]


def test_tipo_de_foto_invalido(client, profe):
    iid = _crear(client, profe)
    pid = _agregar(client, profe, iid, _persona(1)).get_json()["data"]["id"]
    assert _subir(client, profe, iid, pid, "selfie").status_code == 422


def test_reemplazar_foto_borra_la_anterior(client, profe, almacen, app):
    from app.models import InscripcionPersona
    from app.extensions import db

    iid = _crear(client, profe)
    pid = _agregar(client, profe, iid, _persona(1)).get_json()["data"]["id"]
    _subir(client, profe, iid, pid)
    with app.app_context():
        primera = db.session.get(InscripcionPersona, pid).foto_cara_key
    _subir(client, profe, iid, pid)
    with app.app_context():
        segunda = db.session.get(InscripcionPersona, pid).foto_cara_key
    assert primera != segunda
    assert not (almacen.base / primera).exists()
    assert (almacen.base / segunda).exists()


def test_borrar_persona_e_inscripcion_borra_sus_fotos(client, profe, almacen):
    iid = _crear(client, profe)
    p1 = _agregar(client, profe, iid, _persona(1)).get_json()["data"]["id"]
    p2 = _agregar(client, profe, iid, _persona(2)).get_json()["data"]["id"]
    for pid in (p1, p2):
        _subir(client, profe, iid, pid, "cara")
    carpeta = almacen.base / str(iid)
    assert len(list(carpeta.iterdir())) == 2

    assert client.delete(f"{API}/inscripciones/{iid}/personas/{p1}", headers=profe).status_code == 200
    assert len(list(carpeta.iterdir())) == 1
    assert client.delete(f"{API}/inscripciones/{iid}", headers=profe).status_code == 200
    assert list(carpeta.iterdir()) == []


def test_foto_ajena_da_404(client, profe):
    iid = _crear(client, profe)
    pid = _agregar(client, profe, iid, _persona(1)).get_json()["data"]["id"]
    _subir(client, profe, iid, pid)
    otro = _entrenador(client, "otro@gmail.com")
    assert client.get(f"{API}/inscripciones/{iid}/personas/{pid}/fotos/cara", headers=otro).status_code == 404
    assert _subir(client, otro, iid, pid).status_code == 404


def test_la_gestion_puede_ver_las_fotos(client, auth, profe):
    iid = _crear(client, profe)
    pid = _agregar(client, profe, iid, _persona(1)).get_json()["data"]["id"]
    _subir(client, profe, iid, pid, "documento")
    r = client.get(f"{API}/inscripciones/{iid}/personas/{pid}/fotos/documento", headers=auth)
    assert r.status_code == 200


def test_sin_almacen_configurado_responde_503(client, profe, app):
    iid = _crear(client, profe)
    pid = _agregar(client, profe, iid, _persona(1)).get_json()["data"]["id"]
    app.extensions["almacen"] = None
    r = _subir(client, profe, iid, pid)
    assert r.status_code == 503
    assert r.get_json()["error"]["code"] == "STORAGE_UNAVAILABLE"
    # Los datos sin foto siguen funcionando.
    assert _agregar(client, profe, iid, _persona(2)).status_code == 201


# --- Envío ----------------------------------------------------------------------


def test_enviar_incompleta_dice_que_falta(client, profe):
    iid = _crear(client, profe)
    pid = _agregar(client, profe, iid, _persona(1)).get_json()["data"]["id"]
    _subir(client, profe, iid, pid, "cara")
    r = client.post(f"{API}/inscripciones/{iid}/enviar", headers=profe, json={"acepta_politica": True})
    assert r.status_code == 422
    faltan = r.get_json()["error"]["details"]["faltantes"]
    assert any("al menos 7 jugadores" in f for f in faltan)
    assert any("entrenador" in f for f in faltan)
    assert "Jugador B: falta la foto del documento" in faltan


def test_enviar_exige_autorizar_los_datos(client, profe):
    iid = _crear(client, profe)
    _equipo_completo(client, profe, iid)
    r = client.post(f"{API}/inscripciones/{iid}/enviar", headers=profe, json={})
    assert r.status_code == 422
    assert "acepta_politica" in r.get_json()["error"]["details"]


def test_enviar_y_queda_congelada(client, profe):
    iid = _crear(client, profe)
    _equipo_completo(client, profe, iid)
    r = client.post(f"{API}/inscripciones/{iid}/enviar", headers=profe, json={"acepta_politica": True})
    assert r.status_code == 200
    data = r.get_json()["data"]
    assert data["estado"] == "ENVIADA" and data["editable"] is False
    assert data["politica_version"] and data["enviada_at"]
    assert data["faltantes"] == [] and data["fotos_pendientes"] == 0

    pid = data["personas"][0]["id"]
    assert _agregar(client, profe, iid, _persona(20)).status_code == 409
    assert client.put(f"{API}/inscripciones/{iid}/personas/{pid}", headers=profe, json={"nombre": "Otro"}).status_code == 409
    assert _subir(client, profe, iid, pid).status_code == 409
    assert client.delete(f"{API}/inscripciones/{iid}", headers=profe).status_code == 409
    # Pero puede seguir viendo sus fotos.
    assert client.get(f"{API}/inscripciones/{iid}/personas/{pid}/fotos/cara", headers=profe).status_code == 200


def test_no_se_envia_un_borrador_con_inscripciones_cerradas(client, auth, profe):
    iid = _crear(client, profe)
    _equipo_completo(client, profe, iid)
    client.put(f"{API}/inscripcion/config", headers=auth, json={"abiertas": False})
    r = client.post(f"{API}/inscripciones/{iid}/enviar", headers=profe, json={"acepta_politica": True})
    assert r.status_code == 409


def test_una_observada_se_corrige_y_reenvia_aunque_hayan_cerrado(client, auth, profe, app):
    from app.extensions import db
    from app.models import Inscripcion

    iid = _crear(client, profe)
    _equipo_completo(client, profe, iid)
    client.post(f"{API}/inscripciones/{iid}/enviar", headers=profe, json={"acepta_politica": True})
    # La revisión es de la fase D: acá se simula que el organizador la observó.
    with app.app_context():
        insc = db.session.get(Inscripcion, iid)
        insc.estado = "OBSERVADA"
        insc.observacion = "La foto del documento del 3 no se lee"
        db.session.commit()
    client.put(f"{API}/inscripcion/config", headers=auth, json={"abiertas": False})

    data = client.get(f"{API}/inscripciones/{iid}", headers=profe).get_json()["data"]
    assert data["editable"] is True
    assert data["observacion"] == "La foto del documento del 3 no se lee"
    pid = data["personas"][2]["id"]
    assert _subir(client, profe, iid, pid, "documento").status_code == 200
    r = client.post(f"{API}/inscripciones/{iid}/enviar", headers=profe, json={"acepta_politica": True})
    assert r.status_code == 200
    assert r.get_json()["data"]["estado"] == "ENVIADA"


def test_los_datos_privados_no_salen_por_las_rutas_publicas(client, profe):
    iid = _crear(client, profe)
    _equipo_completo(client, profe, iid)
    for ruta in ("/equipos", "/jugadores"):
        cuerpo = json.dumps(client.get(f"{API}{ruta}").get_json())
        assert "10000001" not in cuerpo and "2011-05-20" not in cuerpo


# --- Cliente de Supabase Storage (sin red) -------------------------------------


class _Respuesta:
    def __init__(self, cuerpo=b"ok"):
        self.cuerpo = cuerpo

    def read(self):
        return self.cuerpo

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def test_supabase_arma_bien_las_peticiones(app, monkeypatch):
    from app.services import almacen as mod

    pedidas = []

    def falso_urlopen(req, timeout):
        pedidas.append(req)
        return _Respuesta(b"bytes-de-la-foto")

    monkeypatch.setattr(mod.urllib.request, "urlopen", falso_urlopen)
    cliente = mod.AlmacenSupabase("https://abc.supabase.co/", "llave-secreta", "inscripciones")
    clave = "12/" + "a" * 32 + ".jpg"

    with app.app_context():
        cliente.guardar(clave, b"jpeg")
        assert cliente.leer(clave) == b"bytes-de-la-foto"
        cliente.borrar([clave])

    subir, leer, borrar = pedidas
    assert subir.get_method() == "POST"
    assert subir.full_url == f"https://abc.supabase.co/storage/v1/object/inscripciones/{clave}"
    assert subir.get_header("Authorization") == "Bearer llave-secreta"
    assert subir.get_header("Content-type") == "image/jpeg"
    assert leer.full_url.endswith(f"/storage/v1/object/authenticated/inscripciones/{clave}")
    assert borrar.get_method() == "DELETE"
    assert json.loads(borrar.data) == {"prefixes": [clave]}


@pytest.mark.parametrize(
    "llave, con_bearer",
    [("sb_secret_abc123", False), ("eyJhbGciOiJIUzI1NiJ9.x.y", True)],
)
def test_supabase_llave_nueva_solo_en_apikey(app, monkeypatch, llave, con_bearer):
    """La llave secreta nueva no es un JWT: mandarla como Bearer la rompe."""
    from app.services import almacen as mod

    pedidas = []
    monkeypatch.setattr(mod.urllib.request, "urlopen", lambda req, timeout: pedidas.append(req) or _Respuesta())
    with app.app_context():
        mod.AlmacenSupabase("https://abc.supabase.co", llave, "b").guardar("1/" + "c" * 32 + ".jpg", b"x")
    assert pedidas[0].get_header("Apikey") == llave
    assert (pedidas[0].get_header("Authorization") is not None) is con_bearer


def test_supabase_caido_es_503_y_no_encontrado_es_404(app, monkeypatch):
    import urllib.error

    from app.services import almacen as mod

    cliente = mod.AlmacenSupabase("https://abc.supabase.co", "k", "b")
    clave = "1/" + "b" * 32 + ".jpg"

    def caido(req, timeout):
        raise urllib.error.URLError("sin red")

    def no_existe(req, timeout):
        raise urllib.error.HTTPError(req.full_url, 400, "x", {}, io.BytesIO(b'{"error":"not_found"}'))

    with app.app_context():
        monkeypatch.setattr(mod.urllib.request, "urlopen", caido)
        with pytest.raises(mod.AlmacenNoDisponible):
            cliente.leer(clave)
        monkeypatch.setattr(mod.urllib.request, "urlopen", no_existe)
        with pytest.raises(mod.ArchivoNoEncontrado):
            cliente.leer(clave)


@pytest.mark.parametrize(
    "pegada",
    [
        "https://abc.supabase.co",
        " https://abc.supabase.co/ ",
        "https://abc.supabase.co/storage/v1",
        "https://abc.supabase.co/rest/v1/",
    ],
)
def test_url_de_supabase_se_limpia(pegada):
    from app.services.almacen import AlmacenSupabase

    cliente = AlmacenSupabase(pegada, "k", "b")
    assert cliente.url == "https://abc.supabase.co"
    assert cliente.host == "abc.supabase.co"


def test_claves_de_archivo_raras_se_rechazan(app):
    from app.services.almacen import AlmacenLocal

    local = AlmacenLocal(app.config["LOCAL_STORAGE_DIR"])
    for clave in ("../../etc/passwd", "1/../../x.jpg", "abc.jpg", "1/ABC.jpg"):
        with pytest.raises(ValueError):
            local.leer(clave)


def test_foto_girada_por_el_celular_se_endereza():
    from app.services.imagenes import procesar_foto

    exif = Image.Exif()
    exif[0x0112] = 6  # Orientation: rotada 90° (foto vertical guardada acostada)
    resultado = Image.open(io.BytesIO(procesar_foto(_foto(1200, 900, exif=exif), "documento")))
    assert resultado.size == (900, 1200)


# --- Revisión del organizador (fase D) -----------------------------------------


def _enviada(client, h, nombre="Corazonista A", jugadores=7, categoria="CADETE_MASCULINO"):
    iid = _crear(client, h, nombre, categoria)
    _equipo_completo(client, h, iid, jugadores)
    r = client.post(f"{API}/inscripciones/{iid}/enviar", headers=h, json={"acepta_politica": True})
    assert r.status_code == 200, r.get_json()
    return iid


def _organizador(client, auth):
    client.post(
        f"{API}/usuarios",
        headers=auth,
        json={"nombre": "Orga Nizadora", "username": "orga", "password": CLAVE, "rol": "ORGANIZADOR"},
    )
    r = client.post(f"{API}/auth/login", json={"username": "orga", "password": CLAVE})
    return _bearer(r.get_json()["access_token"])


def test_aprobar_crea_el_equipo_y_sus_jugadores(client, auth, profe, app):
    iid = _enviada(client, profe, "Halcones")
    orga = _organizador(client, auth)
    r = client.post(f"{API}/inscripciones/{iid}/aprobar", headers=orga, json={"grupo": "b"})
    assert r.status_code == 200, r.get_json()
    data = r.get_json()["data"]
    assert data["estado"] == "APROBADA" and data["equipo_id"]
    assert data["revisada_por"] == "orga" and data["revisada_at"]

    equipo = client.get(f"{API}/equipos/{data['equipo_id']}").get_json()["data"]
    assert equipo["nombre"] == "Halcones" and equipo["categoria"] == "CADETE_MASCULINO"
    assert equipo["grupo"] == "B"
    jugadores = client.get(f"{API}/jugadores?equipo_id={data['equipo_id']}").get_json()["data"]
    # Solo los jugadores (no el entrenador), y sin ningún dato privado.
    assert sorted(j["numero_camiseta"] for j in jugadores) == list(range(1, 8))
    assert {j["nombre"] for j in jugadores} == {_nombre(n) for n in range(1, 8)}
    for j in jugadores:
        assert not {"numero_documento", "fecha_nacimiento", "tipo_documento"} & set(j)

    # Aprobada: nadie la vuelve a tocar ni a aprobar.
    assert client.post(f"{API}/inscripciones/{iid}/aprobar", headers=orga, json={}).status_code == 409
    assert _agregar(client, auth, iid, _persona(20)).status_code == 409
    assert _agregar(client, profe, iid, _persona(20)).status_code == 409


def test_solo_se_revisa_una_enviada(client, auth, profe):
    iid = _crear(client, profe)
    r = client.post(f"{API}/inscripciones/{iid}/aprobar", headers=auth, json={})
    assert r.status_code == 409
    assert "todavía no la ha enviado" in r.get_json()["error"]["message"]
    r = client.post(f"{API}/inscripciones/{iid}/observar", headers=auth, json={"observacion": "x"})
    assert r.status_code == 409


def test_el_entrenador_no_se_aprueba_a_si_mismo(client, profe):
    iid = _enviada(client, profe)
    assert client.post(f"{API}/inscripciones/{iid}/aprobar", headers=profe, json={}).status_code == 403
    assert client.post(f"{API}/inscripciones/{iid}/observar", headers=profe, json={"observacion": "x"}).status_code == 403


def test_no_aprueba_si_ya_hay_un_equipo_con_ese_nombre(client, auth, profe):
    client.post(f"{API}/equipos", headers=auth, json={"nombre": "HALCONES", "categoria": "CADETE_MASCULINO"})
    iid = _enviada(client, profe, "Halcones")
    r = client.post(f"{API}/inscripciones/{iid}/aprobar", headers=auth, json={})
    assert r.status_code == 409
    assert "Ya hay un equipo" in r.get_json()["error"]["message"]
    assert client.get(f"{API}/inscripciones/{iid}", headers=auth).get_json()["data"]["estado"] == "ENVIADA"


def test_observar_devuelve_al_entrenador_con_lo_que_debe_corregir(client, auth, profe):
    iid = _enviada(client, profe)
    personas = client.get(f"{API}/inscripciones/{iid}", headers=auth).get_json()["data"]["personas"]
    p1, p2 = personas[0]["id"], personas[1]["id"]
    r = client.post(
        f"{API}/inscripciones/{iid}/observar",
        headers=auth,
        json={"observacion": "  Revisen las fotos.  ", "personas": [{"id": p1, "observacion": "Documento borroso"}]},
    )
    assert r.status_code == 200, r.get_json()

    # El entrenador la ve observada, editable y con la nota en la persona.
    data = client.get(f"{API}/inscripciones/{iid}", headers=profe).get_json()["data"]
    assert data["estado"] == "OBSERVADA" and data["editable"] is True
    assert data["observacion"] == "Revisen las fotos."
    notas = {p["id"]: p["observacion"] for p in data["personas"]}
    assert notas[p1] == "Documento borroso" and notas[p2] is None
    assert _subir(client, profe, iid, p1, "documento").status_code == 200

    # La reenvía; en la nueva revisión, lo que no se marca queda limpio.
    assert client.post(f"{API}/inscripciones/{iid}/enviar", headers=profe, json={"acepta_politica": True}).status_code == 200
    client.post(
        f"{API}/inscripciones/{iid}/observar",
        headers=auth,
        json={"personas": [{"id": p2, "observacion": "Camiseta no coincide"}]},
    )
    data = client.get(f"{API}/inscripciones/{iid}", headers=profe).get_json()["data"]
    notas = {p["id"]: p["observacion"] for p in data["personas"]}
    assert notas[p1] is None and notas[p2] == "Camiseta no coincide"
    assert data["observacion"] is None

    # Y al aprobarla se limpian todas.
    client.post(f"{API}/inscripciones/{iid}/enviar", headers=profe, json={"acepta_politica": True})
    data = client.post(f"{API}/inscripciones/{iid}/aprobar", headers=auth, json={}).get_json()["data"]
    assert all(p["observacion"] is None for p in data["personas"])


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"observacion": "   "},
        {"personas": [{"id": 1, "observacion": ""}]},
        {"observacion": "x" * 1001},
        {"personas": "no-es-lista"},
    ],
)
def test_observar_exige_decir_que_corregir(client, auth, profe, body):
    iid = _enviada(client, profe)
    r = client.post(f"{API}/inscripciones/{iid}/observar", headers=auth, json=body)
    assert r.status_code == 422


def test_observar_no_acepta_personas_de_otro_equipo(client, auth, profe):
    iid = _enviada(client, profe)
    r = client.post(
        f"{API}/inscripciones/{iid}/observar", headers=auth, json={"personas": [{"id": 9999, "observacion": "x"}]}
    )
    assert r.status_code == 422


def test_la_gestion_corrige_una_enviada_sin_devolverla(client, auth, profe):
    iid = _enviada(client, profe)
    pid = client.get(f"{API}/inscripciones/{iid}", headers=auth).get_json()["data"]["personas"][0]["id"]
    url = f"{API}/inscripciones/{iid}/personas/{pid}"
    assert client.put(url, headers=profe, json={"nombre": "Juan Pérez"}).status_code == 409
    r = client.put(url, headers=auth, json={"nombre": "Juan Pérez"})
    assert r.status_code == 200
    assert _subir(client, auth, iid, pid, "cara").status_code == 200
    assert client.get(f"{API}/inscripciones/{iid}", headers=auth).get_json()["data"]["estado"] == "ENVIADA"


def test_alerta_si_un_documento_esta_en_otro_equipo(client, auth, profe, abiertas):
    a = _enviada(client, profe, "Halcones")
    otro = _entrenador(client, correo="otro@gmail.com")
    b = _crear(client, otro, "Águilas", "INFANTIL_MASCULINO")
    # El jugador 1 de Halcones (documento 10000001) aparece también en Águilas.
    _agregar(client, otro, b, _persona(5, nombre="Pedro Ruiz", numero_documento="10.000.001"))

    det = client.get(f"{API}/inscripciones/{a}", headers=auth).get_json()["data"]
    assert len(det["alertas"]) == 1
    alerta = det["alertas"][0]
    assert alerta["otra_inscripcion_id"] == b
    assert "«Águilas»" in alerta["mensaje"] and "Pedro Ruiz" in alerta["mensaje"]
    lista = {i["id"]: i for i in client.get(f"{API}/inscripciones", headers=auth).get_json()["data"]}
    assert lista[a]["alertas"] == 1 and lista[b]["alertas"] == 1

    # El entrenador no ve datos de otros equipos.
    assert "alertas" not in client.get(f"{API}/inscripciones/{b}", headers=otro).get_json()["data"]
    assert "alertas" not in client.get(f"{API}/inscripciones", headers=otro).get_json()["data"][0]
    # Y la alerta no bloquea: se puede aprobar igual.
    assert client.post(f"{API}/inscripciones/{a}/aprobar", headers=auth, json={}).status_code == 200


def test_la_gestion_inscribe_a_nombre_de_un_entrenador(client, auth, profe):
    cuentas = client.get(f"{API}/inscripcion/entrenadores", headers=auth).get_json()["data"]
    assert [c["correo"] for c in cuentas] == ["profe@gmail.com"]
    assert cuentas[0]["total_inscripciones"] == 0 and cuentas[0]["telefono"] == "+573001234567"
    # Aunque ya hayan cerrado.
    client.put(f"{API}/inscripcion/config", headers=auth, json={"abiertas": False})
    r = client.post(
        f"{API}/inscripciones",
        headers=auth,
        json={"nombre_equipo": "Leones", "categoria": "CADETE_FEMENINO", "delegado_id": cuentas[0]["id"]},
    )
    assert r.status_code == 201, r.get_json()
    iid = r.get_json()["data"]["id"]
    assert r.get_json()["data"]["delegado_correo"] == "profe@gmail.com"
    # El entrenador la ve en sus equipos.
    assert [i["id"] for i in client.get(f"{API}/inscripciones", headers=profe).get_json()["data"]] == [iid]
    _equipo_completo(client, auth, iid)
    assert client.post(f"{API}/inscripciones/{iid}/enviar", headers=auth, json={"acepta_politica": True}).status_code == 200


def test_a_nombre_de_quien_debe_ser_un_entrenador(client, auth, profe):
    client.post(
        f"{API}/usuarios",
        headers=auth,
        json={"nombre": "Esta Dística", "username": "estad", "password": CLAVE, "rol": "ESTADISTICAS"},
    )
    otra = client.get(f"{API}/usuarios?rol=ESTADISTICAS", headers=auth).get_json()["data"][0]
    for delegado_id in (otra["id"], 9999, "1", None):
        r = client.post(
            f"{API}/inscripciones",
            headers=auth,
            json={"nombre_equipo": "Leones", "categoria": "CADETE_FEMENINO", "delegado_id": delegado_id},
        )
        assert r.status_code == 422, delegado_id


def test_solo_la_gestion_lista_entrenadores(client, profe):
    assert client.get(f"{API}/inscripcion/entrenadores", headers=profe).status_code == 403


# --- Camiseta opcional (2026-11-27) ---------------------------------------------
# En balonmano el número cambia: al inscribir es opcional y, ya aprobado, el
# entrenador lo pone o lo cambia desde su panel.


def test_jugador_sin_camiseta_se_inscribe(client, profe):
    iid = _crear(client, profe)
    sin = _persona(1)
    del sin["numero_camiseta"]
    r = _agregar(client, profe, iid, sin)
    assert r.status_code == 201, r.get_json()
    assert r.get_json()["data"]["numero_camiseta"] is None
    # Otro sin número tampoco choca, y vacío cuenta como sin número.
    assert _agregar(client, profe, iid, _persona(2, numero_camiseta=None)).status_code == 201
    assert _agregar(client, profe, iid, _persona(3, numero_camiseta="")).status_code == 201
    # El que sí lo pone sigue sin poder repetirlo.
    assert _agregar(client, profe, iid, _persona(4, numero_camiseta=10)).status_code == 201
    assert _agregar(client, profe, iid, _persona(5, numero_camiseta=10)).status_code == 409


def _aprobada_con_sin_numero(client, auth, profe):
    """Aprobada con 7 jugadores: el 1 y el 2 sin número, del 3 al 7 con su número."""
    iid = _crear(client, profe, "Halcones")
    personas = [_persona(n, numero_camiseta=None if n <= 2 else n) for n in range(1, 8)]
    personas.append(_persona(99, tipo="ENTRENADOR", nombre="Luis Pérez", tipo_documento="CC"))
    for data in personas:
        r = _agregar(client, profe, iid, data)
        assert r.status_code == 201, r.get_json()
        pid = r.get_json()["data"]["id"]
        _subir(client, profe, iid, pid, "cara")
        _subir(client, profe, iid, pid, "documento")
        _subir(client, profe, iid, pid, "reverso")
    assert client.post(f"{API}/inscripciones/{iid}/enviar", headers=profe, json={"acepta_politica": True}).status_code == 200
    r = client.post(f"{API}/inscripciones/{iid}/aprobar", headers=auth, json={})
    assert r.status_code == 200, r.get_json()
    return iid, r.get_json()["data"]["equipo_id"]


def test_aprobar_con_jugadores_sin_numero(client, auth, profe):
    iid, eid = _aprobada_con_sin_numero(client, auth, profe)
    jugadores = client.get(f"{API}/jugadores?equipo_id={eid}").get_json()["data"]
    # Con número primero, en orden; los «s/n» al final.
    assert [j["numero_camiseta"] for j in jugadores] == [3, 4, 5, 6, 7, None, None]
    assert client.get(f"{API}/equipos/{eid}").status_code == 200


def test_el_entrenador_pone_e_intercambia_numeros(client, auth, profe):
    iid, eid = _aprobada_con_sin_numero(client, auth, profe)
    r = client.get(f"{API}/inscripciones/{iid}/camisetas", headers=profe)
    assert r.status_code == 200
    data = r.get_json()["data"]
    assert data["jugando_ahora"] is False
    por_numero = {j["numero_camiseta"]: j["id"] for j in data["jugadores"] if j["numero_camiseta"]}
    sin = [j["id"] for j in data["jugadores"] if j["numero_camiseta"] is None]

    # Intercambio 3 <-> 4, número a los que no tenían y quitarle el suyo al 7.
    cambios = [
        {"id": por_numero[3], "numero_camiseta": 4},
        {"id": por_numero[4], "numero_camiseta": 3},
        {"id": sin[0], "numero_camiseta": 10},
        {"id": sin[1], "numero_camiseta": 11},
        {"id": por_numero[7], "numero_camiseta": None},
    ]
    r = client.put(f"{API}/inscripciones/{iid}/camisetas", headers=profe, json={"jugadores": cambios})
    assert r.status_code == 200, r.get_json()
    nuevos = {j["id"]: j["numero_camiseta"] for j in r.get_json()["data"]["jugadores"]}
    assert nuevos[por_numero[3]] == 4 and nuevos[por_numero[4]] == 3
    assert nuevos[sin[0]] == 10 and nuevos[por_numero[7]] is None
    # Lo público ya muestra los números nuevos.
    publicos = {j["id"]: j["numero_camiseta"] for j in client.get(f"{API}/jugadores?equipo_id={eid}").get_json()["data"]}
    assert publicos == nuevos


def test_numeros_repetidos_o_invalidos_no_se_guardan(client, auth, profe):
    iid, eid = _aprobada_con_sin_numero(client, auth, profe)
    jugadores = client.get(f"{API}/inscripciones/{iid}/camisetas", headers=profe).get_json()["data"]["jugadores"]
    con5 = next(j["id"] for j in jugadores if j["numero_camiseta"] == 5)
    sin = next(j["id"] for j in jugadores if j["numero_camiseta"] is None)

    r = client.put(f"{API}/inscripciones/{iid}/camisetas", headers=profe, json={"jugadores": [{"id": sin, "numero_camiseta": 5}]})
    assert r.status_code == 409 and "El número 5 quedó repetido" in r.get_json()["error"]["message"]
    r = client.put(f"{API}/inscripciones/{iid}/camisetas", headers=profe, json={"jugadores": [{"id": sin, "numero_camiseta": 100}]})
    assert r.status_code == 422
    r = client.put(f"{API}/inscripciones/{iid}/camisetas", headers=profe, json={"jugadores": [{"id": 999999, "numero_camiseta": 1}]})
    assert r.status_code == 422
    # Nada cambió.
    despues = client.get(f"{API}/inscripciones/{iid}/camisetas", headers=profe).get_json()["data"]["jugadores"]
    assert despues == jugadores and con5


def test_camisetas_solo_del_dueno_y_ya_aprobada(client, auth, profe):
    iid, eid = _aprobada_con_sin_numero(client, auth, profe)
    otro = _entrenador(client, "otro@gmail.com")
    assert client.get(f"{API}/inscripciones/{iid}/camisetas", headers=otro).status_code == 404
    jid = client.get(f"{API}/inscripciones/{iid}/camisetas", headers=profe).get_json()["data"]["jugadores"][0]["id"]
    r = client.put(f"{API}/inscripciones/{iid}/camisetas", headers=otro, json={"jugadores": [{"id": jid, "numero_camiseta": 50}]})
    assert r.status_code == 404
    # La gestión sí puede.
    r = client.put(f"{API}/inscripciones/{iid}/camisetas", headers=auth, json={"jugadores": [{"id": jid, "numero_camiseta": 50}]})
    assert r.status_code == 200
    # Sin aprobar todavía: no hay equipo del torneo al que ponerle números.
    borrador = _crear(client, profe, "Otro Equipo")
    assert client.get(f"{API}/inscripciones/{borrador}/camisetas", headers=profe).status_code == 409


def test_no_se_cambian_numeros_con_el_partido_en_juego(client, auth, profe, app):
    iid, eid = _aprobada_con_sin_numero(client, auth, profe)
    from datetime import date, time

    from app.extensions import db
    from app.models import Equipo, Partido

    with app.app_context():
        rival = Equipo(nombre="Rival", categoria="CADETE_MASCULINO", grupo="A")
        db.session.add(rival)
        db.session.flush()
        db.session.add(Partido(
            equipo_local_id=eid, equipo_visitante_id=rival.id, fecha=date(2026, 12, 16), hora=time(8, 0),
            cancha="Coliseo", categoria="CADETE_MASCULINO", grupo="A", fase="GRUPOS", estado="EN_CURSO",
        ))
        db.session.commit()
    data = client.get(f"{API}/inscripciones/{iid}/camisetas", headers=profe).get_json()["data"]
    assert data["jugando_ahora"] is True
    jid = data["jugadores"][0]["id"]
    r = client.put(f"{API}/inscripciones/{iid}/camisetas", headers=profe, json={"jugadores": [{"id": jid, "numero_camiseta": 50}]})
    assert r.status_code == 409 and "jugando un partido ahora" in r.get_json()["error"]["message"]


# --- Reglas editables desde el panel (2026-11-27) ----------------------------------


def test_las_reglas_se_cambian_desde_el_panel_y_se_aplican(client, auth, profe):
    r = client.put(f"{API}/inscripcion/config", headers=auth,
                   json={"min_jugadores": 2, "max_jugadores": 3, "max_asistentes": 0})
    assert r.status_code == 200, r.get_json()
    estado = client.get(f"{API}/inscripcion/estado").get_json()["data"]
    assert (estado["min_jugadores"], estado["max_jugadores"], estado["max_asistentes"]) == (2, 3, 0)
    assert "codigo" not in estado

    iid = _crear(client, profe)
    for n in range(1, 4):
        assert _agregar(client, profe, iid, _persona(n)).status_code == 201
    r = _agregar(client, profe, iid, _persona(4))
    assert r.status_code == 409 and "máximo de 3 jugadores" in r.get_json()["error"]["message"]
    r = _agregar(client, profe, iid, _persona(50, tipo="ASISTENTE", nombre="Asis Tente", tipo_documento="CC"))
    assert r.status_code == 409
    faltan = client.get(f"{API}/inscripciones/{iid}", headers=profe).get_json()["data"]["faltantes"]
    assert not any("al menos" in f for f in faltan)  # con 3 ya pasa el mínimo de 2


def test_reglas_invalidas_no_se_guardan(client, auth):
    for cuerpo in ({"min_jugadores": 0}, {"max_jugadores": 99}, {"max_asistentes": -1}, {"min_jugadores": "7"}):
        assert client.put(f"{API}/inscripcion/config", headers=auth, json=cuerpo).status_code == 422, cuerpo
    r = client.put(f"{API}/inscripcion/config", headers=auth, json={"min_jugadores": 10, "max_jugadores": 8})
    assert r.status_code == 422 and "min_jugadores" in r.get_json()["error"]["details"]
    # No quedó nada a medias.
    config = client.get(f"{API}/inscripcion/config", headers=auth).get_json()["data"]
    assert (config["min_jugadores"], config["max_jugadores"]) == (7, 16)


# --- Reverso del documento (2026-11-30) ------------------------------------
# En la TI la fecha de nacimiento está atrás: TI, CC y CE piden la foto de atrás.


def test_ti_y_cedula_piden_el_reverso_pasaporte_no(client, profe):
    iid = _crear(client, profe)
    ti = _agregar(client, profe, iid, _persona(1)).get_json()["data"]
    pas = _agregar(client, profe, iid, _persona(2, tipo_documento="PASAPORTE", numero_documento="AB123456")).get_json()["data"]
    assert ti["pide_reverso"] is True and pas["pide_reverso"] is False
    for p in (ti, pas):
        _subir(client, profe, iid, p["id"], "cara")
        _subir(client, profe, iid, p["id"], "documento")
    faltan = client.get(f"{API}/inscripciones/{iid}", headers=profe).get_json()["data"]["faltantes"]
    assert any("falta la foto de atrás del documento" in f and _nombre(1) in f for f in faltan)
    assert not any(_nombre(2) in f for f in faltan)
    r = _subir(client, profe, iid, ti["id"], "reverso")
    assert r.status_code == 200 and r.get_json()["data"]["tiene_foto_reverso"] is True
    faltan = client.get(f"{API}/inscripciones/{iid}", headers=profe).get_json()["data"]["faltantes"]
    assert not any(_nombre(1) in f for f in faltan)


def test_el_reverso_se_ve_y_se_borra_con_la_persona(client, profe, almacen):
    iid = _crear(client, profe)
    pid = _agregar(client, profe, iid, _persona(1)).get_json()["data"]["id"]
    assert _subir(client, profe, iid, pid, "reverso").status_code == 200
    foto = client.get(f"{API}/inscripciones/{iid}/personas/{pid}/fotos/reverso", headers=profe)
    assert foto.status_code == 200 and foto.mimetype == "image/jpeg"
    carpeta = almacen.base / str(iid)
    assert len(list(carpeta.iterdir())) == 1
    assert client.delete(f"{API}/inscripciones/{iid}/personas/{pid}", headers=profe).status_code == 200
    assert list(carpeta.iterdir()) == []

