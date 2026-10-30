"""Carga masiva de equipos y jugadores desde Excel."""

import io

import pytest
from openpyxl import Workbook, load_workbook

A = "/api/v1"


def _xlsx(equipos=None, jugadores=None, enc_equipos=None, enc_jugadores=None):
    libro = Workbook()
    libro.remove(libro.active)
    if equipos is not None:
        h = libro.create_sheet("Equipos")
        h.append(enc_equipos or ["Equipo", "Categoría", "Grupo"])
        for fila in equipos:
            h.append(list(fila))
    if jugadores is not None:
        h = libro.create_sheet("Jugadores")
        h.append(enc_jugadores or ["Equipo", "Categoría", "Número", "Nombre"])
        for fila in jugadores:
            h.append(list(fila))
    salida = io.BytesIO()
    libro.save(salida)
    return salida.getvalue()


def _subir(client, auth, contenido, confirmar=False, nombre="nomina.xlsx"):
    url = f"{A}/importar" + ("?confirmar=1" if confirmar else "")
    return client.post(
        url,
        headers=auth,
        data={"archivo": (io.BytesIO(contenido), nombre)},
        content_type="multipart/form-data",
    )


EQUIPOS = [
    ("Club Itagüí", "Cadete Masculino", "A"),
    ("Club Itagüí", "Infantil Femenino", "b"),
    ("Colegio San José", "CADETE_MASCULINO", "A"),
]
JUGADORES = [
    ("Club Itagüí", "Cadete Masculino", 7, "Juan Pérez"),
    ("club itagui", "cadete masculino", "9", "  Luis   Gómez "),
    ("Club Itagüí", "Infantil Femenino", 7.0, "Ana Ríos"),
    ("Colegio San José", "Cadete Masculino", 10, "Pedro Díaz"),
]


def _equipos_en_base(app):
    from app.models import Equipo

    with app.app_context():
        return sorted(
            (e.nombre, e.categoria.value, e.grupo) for e in Equipo.query.all()
        )


def _jugadores_en_base(app):
    from app.models import Jugador

    with app.app_context():
        return sorted(
            (j.equipo.nombre, j.equipo.categoria.value, j.numero_camiseta, j.nombre)
            for j in Jugador.query.all()
        )


# --- Plantilla -------------------------------------------------------------


def test_plantilla_tiene_las_hojas_y_columnas(client, auth):
    r = client.get(f"{A}/importar/plantilla", headers=auth)
    assert r.status_code == 200
    assert "plantilla-equipos-jugadores.xlsx" in r.headers["Content-Disposition"]
    libro = load_workbook(io.BytesIO(r.data))
    assert libro.sheetnames == ["Instrucciones", "Equipos", "Jugadores"]
    assert [c.value for c in libro["Equipos"][1]] == ["Equipo", "Categoría", "Grupo"]
    assert [c.value for c in libro["Jugadores"][1]] == [
        "Equipo",
        "Categoría",
        "Número",
        "Nombre",
    ]
    # La plantilla vacía, subida tal cual, no carga nada ni rompe.
    r = _subir(client, auth, r.data)
    assert r.status_code == 200
    assert r.get_json()["data"]["valido"] is False


def test_solo_el_admin_puede_usarla(client, auth):
    assert client.get(f"{A}/importar/plantilla").status_code == 401
    assert _subir(client, {}, _xlsx(EQUIPOS, JUGADORES)).status_code == 401


# --- Camino feliz ----------------------------------------------------------


def test_revisar_no_guarda_y_confirmar_guarda_todo(client, app, auth):
    archivo = _xlsx(EQUIPOS, JUGADORES)

    r = _subir(client, auth, archivo)
    assert r.status_code == 200, r.get_json()
    data = r.get_json()["data"]
    assert data["valido"] is True
    assert data["importado"] is False
    assert data["errores"] == []
    assert data["resumen"] == {
        "equipos_nuevos": 3,
        "equipos_existentes": 0,
        "jugadores_nuevos": 4,
        "jugadores_ya_cargados": 0,
    }
    assert "_plan" not in data
    assert _equipos_en_base(app) == []  # revisar no escribe nada

    r = _subir(client, auth, archivo, confirmar=True)
    assert r.status_code == 201, r.get_json()
    assert r.get_json()["data"]["importado"] is True
    assert _equipos_en_base(app) == [
        ("Club Itagüí", "CADETE_MASCULINO", "A"),
        ("Club Itagüí", "INFANTIL_FEMENINO", "B"),
        ("Colegio San José", "CADETE_MASCULINO", "A"),
    ]
    assert _jugadores_en_base(app) == [
        ("Club Itagüí", "CADETE_MASCULINO", 7, "Juan Pérez"),
        ("Club Itagüí", "CADETE_MASCULINO", 9, "Luis Gómez"),
        ("Club Itagüí", "INFANTIL_FEMENINO", 7, "Ana Ríos"),
        ("Colegio San José", "CADETE_MASCULINO", 10, "Pedro Díaz"),
    ]


def test_subir_dos_veces_no_duplica_y_permite_completar(client, app, auth):
    assert _subir(client, auth, _xlsx(EQUIPOS, JUGADORES), confirmar=True).status_code == 201

    # Segunda tanda: lo mismo de antes más un jugador nuevo, solo en Jugadores.
    mas = JUGADORES + [("Colegio San José", "Cadete Masculino", 11, "Mario Ruiz")]
    r = _subir(client, auth, _xlsx(jugadores=mas))
    data = r.get_json()["data"]
    assert data["valido"] is True, data["errores"]
    assert data["resumen"]["equipos_nuevos"] == 0
    assert data["resumen"]["jugadores_nuevos"] == 1
    assert data["resumen"]["jugadores_ya_cargados"] == 4

    assert _subir(client, auth, _xlsx(jugadores=mas), confirmar=True).status_code == 201
    assert len(_jugadores_en_base(app)) == 5
    assert len(_equipos_en_base(app)) == 3


def test_equipo_sin_grupo_queda_en_el_a_con_aviso(client, app, auth):
    r = _subir(client, auth, _xlsx([("Cuyabros", "Infantil Masculino", None)], []))
    data = r.get_json()["data"]
    assert data["valido"] is True
    assert data["equipos"][0]["grupo"] == "A"
    assert "grupo A" in data["advertencias"][0]


def test_acepta_encabezados_alternativos_y_sin_columna_grupo(client, app, auth):
    archivo = _xlsx(
        [("Cuyabros", "Infantil Masculino")],
        [("Cuyabros", "Infantil Masculino", 4, "Ana")],
        enc_equipos=["Nombre del equipo", "categoria"],
        enc_jugadores=["Club", "CATEGORÍA", "N°", "Nombre completo"],
    )
    data = _subir(client, auth, archivo).get_json()["data"]
    assert data["valido"] is True, data["errores"]
    assert data["resumen"]["jugadores_nuevos"] == 1


# --- Errores ---------------------------------------------------------------


def _errores(client, auth, archivo):
    r = _subir(client, auth, archivo)
    assert r.status_code == 200, r.get_json()
    data = r.get_json()["data"]
    assert data["valido"] is False
    return [(e["hoja"], e["fila"], e["mensaje"]) for e in data["errores"]]


def test_errores_por_hoja_y_fila(client, auth):
    errores = _errores(
        client,
        auth,
        _xlsx(
            [
                ("Club Itagüí", "Cadete Masculino", "A"),
                ("CLUB ITAGUI", "Cadete Masculino", "A"),  # repetido
                ("", "Cadete Masculino", "A"),  # sin nombre
                ("Tigres", "Juvenil", "A"),  # categoría inválida
                ("X" * 101, "Cadete Masculino", "A"),  # nombre largo
            ],
            [
                ("Club Itagüí", "Cadete Masculino", 7, "Juan"),
                ("Club Itagüí", "Cadete Masculino", 7, "Pedro"),  # camiseta repetida
                ("Club Itagüí", "Cadete Masculino", 7.5, "Luis"),  # número inválido
                ("Club Itagüí", "Cadete Masculino", 0, "Luis"),  # número inválido
                ("Club Itagüí", "Cadete Masculino", "abc", "Luis"),
                ("Club Itagüí", "Cadete Masculino", None, "Luis"),  # sin número
                ("Leones", "Cadete Masculino", 3, "Mario"),  # equipo inexistente
                ("Club Itagüí", "Infantil Femenino", 3, "Sara"),  # otra categoría
                ("Club Itagüí", "Cadete Masculino", 5, ""),  # sin nombre
            ],
        ),
    )
    filas = {(h, f) for h, f, _ in errores}
    assert filas == {
        ("Equipos", 3),
        ("Equipos", 4),
        ("Equipos", 5),
        ("Equipos", 6),
        ("Jugadores", 3),
        ("Jugadores", 4),
        ("Jugadores", 5),
        ("Jugadores", 6),
        ("Jugadores", 7),
        ("Jugadores", 8),
        ("Jugadores", 9),
        ("Jugadores", 10),
    }
    texto = " ".join(m for _, _, m in errores)
    assert "ya aparece en la fila 2" in texto
    assert "categoría no es válida" in texto
    assert "camiseta 7" in texto
    assert "no está en la hoja Equipos" in texto


def test_confirmar_con_errores_no_guarda_nada(client, app, auth):
    archivo = _xlsx(
        [("Club Itagüí", "Cadete Masculino", "A"), ("Tigres", "Juvenil", "A")],
        [("Club Itagüí", "Cadete Masculino", 7, "Juan")],
    )
    r = _subir(client, auth, archivo, confirmar=True)
    assert r.status_code == 422
    detalle = r.get_json()["error"]["details"]
    assert detalle["valido"] is False
    assert detalle["errores"][0]["hoja"] == "Equipos"
    assert _equipos_en_base(app) == []
    assert _jugadores_en_base(app) == []


def test_choques_con_lo_ya_cargado(client, app, auth):
    _subir(client, auth, _xlsx(EQUIPOS, JUGADORES), confirmar=True)
    errores = _errores(
        client,
        auth,
        _xlsx(
            [("Club Itagüí", "Cadete Masculino", "C")],  # ya está en el A
            [("Club Itagüí", "Cadete Masculino", 7, "Otro Nombre")],  # camiseta tomada
        ),
    )
    texto = " ".join(m for _, _, m in errores)
    assert "ya está cargado en el grupo A" in texto
    assert "ya es de «Juan Pérez»" in texto


def test_los_equipos_de_la_demo_no_se_reutilizan(client, app, auth):
    from app.extensions import db
    from app.models import Equipo

    with app.app_context():
        db.session.add(
            Equipo(nombre="Club Itagüí", categoria="CADETE_MASCULINO", grupo="C", origen="seed_demo")
        )
        db.session.commit()
    data = _subir(client, auth, _xlsx(EQUIPOS, JUGADORES)).get_json()["data"]
    assert data["valido"] is True
    assert data["resumen"]["equipos_nuevos"] == 3


@pytest.mark.parametrize(
    "contenido, mensaje",
    [
        (b"esto no es un excel", "No se pudo leer"),
        (b"", "vacío"),
    ],
)
def test_archivos_invalidos(client, auth, contenido, mensaje):
    r = _subir(client, auth, contenido)
    assert r.status_code == 422
    assert mensaje in r.get_json()["error"]["details"]["archivo"]


def test_excel_sin_las_hojas(client, auth):
    libro = Workbook()
    libro.active.title = "Hoja1"
    salida = io.BytesIO()
    libro.save(salida)
    r = _subir(client, auth, salida.getvalue())
    assert r.status_code == 422
    assert "Equipos" in r.get_json()["error"]["details"]["archivo"]


def test_faltan_columnas(client, auth):
    errores = _errores(
        client, auth, _xlsx(jugadores=[("Tigres", 7)], enc_jugadores=["Equipo", "Número"])
    )
    assert errores[0][0] == "Jugadores"
    assert "Faltan las columnas" in errores[0][2]


def test_sin_archivo_o_demasiado_grande(client, auth):
    r = client.post(f"{A}/importar", headers=auth, data={}, content_type="multipart/form-data")
    assert r.status_code == 422
    grande = b"x" * (2 * 1024 * 1024 + 100 * 1024)
    r = _subir(client, auth, grande)
    assert r.status_code == 422
    assert "2 MB" in r.get_json()["error"]["details"]["archivo"]


def _con_entidades(archivo, parte):
    """Mete un DOCTYPE con entidades en una parte del .xlsx (ataque XXE / «billion laughs»)."""
    import zipfile

    entrada = zipfile.ZipFile(io.BytesIO(archivo))
    salida = io.BytesIO()
    with zipfile.ZipFile(salida, "w") as z:
        for item in entrada.infolist():
            datos = entrada.read(item.filename)
            if item.filename == parte:
                cuerpo = datos.split(b"?>", 1)[1] if datos.startswith(b"<?xml") else datos
                datos = (
                    b'<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "aaaaaaaaaa">'
                    b'<!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;">]>' + cuerpo
                )
            z.writestr(item, datos)
    return salida.getvalue()


# workbook.xml se lee al abrir el archivo; la hoja, recién al recorrer sus filas.
@pytest.mark.parametrize("parte", ["xl/workbook.xml", "xl/worksheets/sheet1.xml"])
def test_rechaza_xml_con_entidades(client, app, auth, parte):
    archivo = _con_entidades(_xlsx(jugadores=[("Tigres", "Cadete Masculino", 7, "Ana")]), parte)
    r = _subir(client, auth, archivo)
    assert r.status_code == 422
    assert "No se pudo leer" in r.get_json()["error"]["details"]["archivo"]
    assert _equipos_en_base(app) == []


def test_flujo_completo_con_la_plantilla_descargada(client, app, auth):
    """Lo que va a hacer la coordinación: bajar la plantilla, llenarla y subirla."""
    plantilla = client.get(f"{A}/importar/plantilla", headers=auth).data
    libro = load_workbook(io.BytesIO(plantilla))
    libro["Equipos"].append(["Atlético Envigado", "Cadete Femenino", "A"])
    libro["Equipos"].append(["Cuyabros", "Cadete Femenino", ""])
    for numero, nombre in [(1, "Sara"), (2, "Laura"), (10, "Valentina")]:
        libro["Jugadores"].append(["Atlético Envigado", "Cadete Femenino", numero, nombre])
    libro["Jugadores"].append(["Cuyabros", "Cadete Femenino", 5, "María"])
    salida = io.BytesIO()
    libro.save(salida)

    r = _subir(client, auth, salida.getvalue(), confirmar=True)
    assert r.status_code == 201, r.get_json()
    assert r.get_json()["data"]["resumen"]["jugadores_nuevos"] == 4
    assert _equipos_en_base(app) == [
        ("Atlético Envigado", "CADETE_FEMENINO", "A"),
        ("Cuyabros", "CADETE_FEMENINO", "A"),
    ]
