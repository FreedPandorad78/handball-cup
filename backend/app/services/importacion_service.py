"""Carga masiva de equipos y jugadores desde un Excel (.xlsx).

El archivo tiene dos hojas: «Equipos» (equipo, categoría, grupo) y «Jugadores»
(equipo, categoría, número, nombre). El flujo es en dos pasos:

1. `analizar`: lee y valida TODO sin tocar la base, y arma un plan con lo que
   se crearía y la lista de errores por hoja y fila.
2. `importar`: repite el análisis y, solo si no hay errores, guarda todo en una
   única transacción. O entra el archivo completo o no entra nada.

Subir el mismo archivo dos veces no duplica: los equipos (mismo nombre y
categoría) y los jugadores (mismo equipo, número y nombre) que ya existen se
reconocen y se saltan. Así la coordinación puede mandar las nóminas por partes.
"""

import io
import unicodedata
import zipfile

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils.exceptions import InvalidFileException
from openpyxl.worksheet.datavalidation import DataValidation
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import Equipo, Jugador
from app.models.equipo import CategoriaEnum
from app.utils.errors import ConflictError, ValidationError

MAX_BYTES = 2 * 1024 * 1024  # 2 MB: una nómina completa ocupa decenas de KB.
MAX_FILAS_EQUIPOS = 300
MAX_FILAS_JUGADORES = 6000
MAX_ERRORES = 200

LARGO_EQUIPO = 100  # Equipo.nombre
LARGO_JUGADOR = 150  # Jugador.nombre
LARGO_GRUPO = 10  # Equipo.grupo
GRUPO_POR_DEFECTO = "A"

CATEGORIA_LABEL = {
    c.value: c.value.replace("_", " ").title() for c in CategoriaEnum
}  # CADETE_MASCULINO -> "Cadete Masculino"

# Encabezados aceptados por columna (ya normalizados). El primero es el de la
# plantilla; el resto, variantes que suelen aparecer en listas hechas a mano.
COLUMNAS_EQUIPOS = {
    "equipo": ("EQUIPO", "NOMBRE", "NOMBRE DEL EQUIPO", "CLUB", "INSTITUCION"),
    "categoria": ("CATEGORIA",),
    "grupo": ("GRUPO",),
}
COLUMNAS_JUGADORES = {
    "equipo": ("EQUIPO", "CLUB", "INSTITUCION", "NOMBRE DEL EQUIPO"),
    "categoria": ("CATEGORIA",),
    "numero": ("NUMERO", "N", "NO", "#", "CAMISETA", "NUMERO DE CAMISETA", "DORSAL"),
    "nombre": ("NOMBRE", "JUGADOR", "NOMBRE DEL JUGADOR", "NOMBRE COMPLETO", "JUGADORA"),
}


# --- Utilidades ------------------------------------------------------------


def _normalizar(texto):
    """Mayúsculas, sin tildes, sin signos de puntuación sueltos y con espacios simples."""
    sin_tildes = "".join(
        c
        for c in unicodedata.normalize("NFD", str(texto))
        if unicodedata.category(c) != "Mn"
    )
    limpio = sin_tildes.replace("_", " ").replace(".", " ").replace("º", " ").replace("°", " ").upper()
    return " ".join(limpio.split())


def _texto(valor):
    """Texto de una celda, sin espacios de más. None si está vacía."""
    if valor is None:
        return None
    if isinstance(valor, float) and valor.is_integer():
        valor = int(valor)
    texto = " ".join(str(valor).split())
    return texto or None


_CATEGORIAS_POR_TEXTO = {}
for _c in CategoriaEnum:
    _CATEGORIAS_POR_TEXTO[_normalizar(_c.value)] = _c.value
    _CATEGORIAS_POR_TEXTO[_normalizar(CATEGORIA_LABEL[_c.value])] = _c.value


def _categoria(valor):
    texto = _texto(valor)
    return _CATEGORIAS_POR_TEXTO.get(_normalizar(texto)) if texto else None


def _numero(valor):
    """Número de camiseta: entero positivo (acepta 7, 7.0 y "7")."""
    if isinstance(valor, bool) or valor is None:
        return None
    if isinstance(valor, float):
        return int(valor) if valor.is_integer() and valor > 0 else None
    if isinstance(valor, int):
        return valor if valor > 0 else None
    texto = str(valor).strip()
    return int(texto) if texto.isdigit() and int(texto) > 0 else None


def _clave_equipo(nombre, categoria):
    return (_normalizar(nombre), categoria)


class _Errores:
    def __init__(self):
        self.lista = []
        self.total = 0

    def agregar(self, hoja, fila, mensaje):
        self.total += 1
        if len(self.lista) < MAX_ERRORES:
            self.lista.append({"hoja": hoja, "fila": fila, "mensaje": mensaje})


# --- Lectura del archivo ---------------------------------------------------


_NO_SE_PUDO_LEER = (
    "No se pudo leer el archivo. Debe ser un Excel .xlsx "
    "(en Google Sheets: Archivo → Descargar → Microsoft Excel)."
)
# Lo que puede tirar un .xlsx dañado o malicioso. Las de defusedxml (entidades
# XML, DTD) heredan de ValueError.
_ERRORES_DE_LECTURA = (InvalidFileException, zipfile.BadZipFile, KeyError, OSError, ValueError)


def _abrir(contenido):
    if not contenido:
        raise ValidationError(details={"archivo": "El archivo está vacío"})
    if len(contenido) > MAX_BYTES:
        raise ValidationError(
            details={"archivo": "El archivo pesa más de 2 MB. ¿Tiene imágenes o hojas de más?"}
        )
    try:
        return load_workbook(io.BytesIO(contenido), read_only=True, data_only=True)
    except _ERRORES_DE_LECTURA:
        raise ValidationError(details={"archivo": _NO_SE_PUDO_LEER})


def _hoja(libro, nombre):
    for hoja in libro.worksheets:
        if _normalizar(hoja.title) == _normalizar(nombre):
            return hoja
    return None


def _leer_filas(hoja, nombre_hoja, columnas, max_filas, errores):
    """Filas de la hoja como dicts {columna: valor}, con su número de fila de Excel."""
    filas = hoja.iter_rows(values_only=True)
    encabezado = next(filas, None) or ()
    indices = {}
    for i, celda in enumerate(encabezado):
        if celda is None:
            continue
        nombre = _normalizar(celda)
        for campo, alias in columnas.items():
            if nombre in alias and campo not in indices:
                indices[campo] = i
    faltan = [alias[0].title() for campo, alias in columnas.items() if campo not in indices]
    # El grupo es opcional: si no viene, los equipos nuevos quedan en el A.
    faltan = [f for f in faltan if f != "Grupo"]
    if faltan:
        errores.agregar(
            nombre_hoja, 1, f"Faltan las columnas: {', '.join(faltan)}. Usa la plantilla."
        )
        return []

    resultado = []
    blancas_seguidas = 0
    for numero_fila, fila in enumerate(filas, start=2):
        valores = {
            campo: (fila[i] if i < len(fila) else None) for campo, i in indices.items()
        }
        if all(_texto(v) is None for v in valores.values()):
            # Excel a veces guarda miles de filas vacías con formato. Pasadas
            # 500 seguidas se da la hoja por terminada.
            blancas_seguidas += 1
            if blancas_seguidas > 500:
                break
            continue
        blancas_seguidas = 0
        if len(resultado) >= max_filas:
            errores.agregar(
                nombre_hoja,
                numero_fila,
                f"La hoja tiene más de {max_filas} filas. Divide el archivo en partes.",
            )
            break
        resultado.append((numero_fila, valores))
    return resultado


# --- Análisis --------------------------------------------------------------


def analizar(contenido):
    """Valida el archivo completo y devuelve el plan, sin escribir en la base."""
    libro = _abrir(contenido)
    errores = _Errores()
    advertencias = []

    hoja_equipos = _hoja(libro, "Equipos")
    hoja_jugadores = _hoja(libro, "Jugadores")
    if hoja_equipos is None and hoja_jugadores is None:
        raise ValidationError(
            details={
                "archivo": "El archivo no tiene las hojas «Equipos» ni «Jugadores». "
                "Descarga la plantilla y copia los datos ahí."
            }
        )

    # En modo de solo lectura las hojas se leen recién al recorrerlas: un XML
    # dañado o malicioso dentro de una hoja aparece acá, no al abrir.
    try:
        filas_equipos = (
            _leer_filas(hoja_equipos, "Equipos", COLUMNAS_EQUIPOS, MAX_FILAS_EQUIPOS, errores)
            if hoja_equipos is not None
            else []
        )
        filas_jugadores = (
            _leer_filas(
                hoja_jugadores, "Jugadores", COLUMNAS_JUGADORES, MAX_FILAS_JUGADORES, errores
            )
            if hoja_jugadores is not None
            else []
        )
    except _ERRORES_DE_LECTURA:
        raise ValidationError(details={"archivo": _NO_SE_PUDO_LEER})
    finally:
        libro.close()

    # Equipos reales que ya están cargados. Los de la demo (origen no nulo) no
    # cuentan, esté o no OCULTAR_DATOS_DEMO: se retiran antes del torneo y no
    # deben quedarse con las inscripciones reales.
    existentes = {
        _clave_equipo(e.nombre, e.categoria.value): e
        for e in Equipo.query.filter(Equipo.origen.is_(None)).all()
    }

    # 1. Hoja Equipos
    plan_equipos = {}  # clave -> dict
    fila_de_equipo = {}
    sin_grupo = 0
    for fila, v in filas_equipos:
        nombre = _texto(v.get("equipo"))
        categoria = _categoria(v.get("categoria"))
        grupo_txt = _texto(v.get("grupo"))
        grupo = grupo_txt.upper() if grupo_txt else None
        problemas = []
        if not nombre:
            problemas.append("falta el nombre del equipo")
        elif len(nombre) > LARGO_EQUIPO:
            problemas.append(f"el nombre pasa de {LARGO_EQUIPO} caracteres")
        if categoria is None:
            problemas.append(
                "la categoría no es válida (usa: "
                + ", ".join(CATEGORIA_LABEL.values())
                + ")"
                if _texto(v.get("categoria"))
                else "falta la categoría"
            )
        if grupo and len(grupo) > LARGO_GRUPO:
            problemas.append(f"el grupo pasa de {LARGO_GRUPO} caracteres")
        if problemas:
            errores.agregar("Equipos", fila, "; ".join(problemas).capitalize() + ".")
            continue

        clave = _clave_equipo(nombre, categoria)
        if clave in fila_de_equipo:
            errores.agregar(
                "Equipos",
                fila,
                f"«{nombre}» ({CATEGORIA_LABEL[categoria]}) está repetido: "
                f"ya aparece en la fila {fila_de_equipo[clave]}.",
            )
            continue
        fila_de_equipo[clave] = fila

        existente = existentes.get(clave)
        if existente is not None:
            if grupo and grupo != existente.grupo:
                errores.agregar(
                    "Equipos",
                    fila,
                    f"«{existente.nombre}» ya está cargado en el grupo "
                    f"{existente.grupo}, no en el {grupo}. Si cambió de grupo, "
                    "edítalo desde Equipos en el admin.",
                )
                continue
            plan_equipos[clave] = {
                "nombre": existente.nombre,
                "categoria": categoria,
                "grupo": existente.grupo,
                "nuevo": False,
                "id": existente.id,
            }
        else:
            if not grupo:
                sin_grupo += 1
            plan_equipos[clave] = {
                "nombre": nombre,
                "categoria": categoria,
                "grupo": grupo or GRUPO_POR_DEFECTO,
                "nuevo": True,
                "id": None,
            }

    if sin_grupo:
        advertencias.append(
            f"{sin_grupo} equipo(s) nuevo(s) sin grupo quedan en el grupo "
            f"{GRUPO_POR_DEFECTO}. Puedes cambiarlo después desde Equipos."
        )

    # 2. Hoja Jugadores
    ids_existentes = [p["id"] for p in plan_equipos.values() if p["id"]]
    ids_existentes += [
        e.id for c, e in existentes.items() if c not in plan_equipos
    ]
    camisetas = {}  # (equipo_id, numero) -> nombre ya cargado
    if ids_existentes:
        for j in Jugador.query.filter(Jugador.equipo_id.in_(ids_existentes)).all():
            camisetas[(j.equipo_id, j.numero_camiseta)] = j.nombre

    jugadores_nuevos = []
    jugadores_repetidos = 0
    fila_de_camiseta = {}
    for fila, v in filas_jugadores:
        equipo_txt = _texto(v.get("equipo"))
        categoria = _categoria(v.get("categoria"))
        numero = _numero(v.get("numero"))
        nombre = _texto(v.get("nombre"))
        problemas = []
        if not equipo_txt:
            problemas.append("falta el equipo")
        if categoria is None:
            problemas.append(
                "la categoría no es válida"
                if _texto(v.get("categoria"))
                else "falta la categoría"
            )
        if numero is None:
            problemas.append(
                "el número debe ser un entero mayor que 0"
                if _texto(v.get("numero"))
                else "falta el número de camiseta"
            )
        if not nombre:
            problemas.append("falta el nombre del jugador")
        elif len(nombre) > LARGO_JUGADOR:
            problemas.append(f"el nombre pasa de {LARGO_JUGADOR} caracteres")
        if problemas:
            errores.agregar("Jugadores", fila, "; ".join(problemas).capitalize() + ".")
            continue

        clave = _clave_equipo(equipo_txt, categoria)
        equipo = plan_equipos.get(clave)
        if equipo is None and clave in existentes:
            e = existentes[clave]
            equipo = plan_equipos[clave] = {
                "nombre": e.nombre,
                "categoria": categoria,
                "grupo": e.grupo,
                "nuevo": False,
                "id": e.id,
            }
        if equipo is None:
            errores.agregar(
                "Jugadores",
                fila,
                f"El equipo «{equipo_txt}» ({CATEGORIA_LABEL[categoria]}) no está en "
                "la hoja Equipos ni cargado en el sistema. Revisa que el nombre y la "
                "categoría sean iguales en las dos hojas.",
            )
            continue

        camiseta = (clave, numero)
        if camiseta in fila_de_camiseta:
            errores.agregar(
                "Jugadores",
                fila,
                f"La camiseta {numero} de «{equipo['nombre']}» está repetida: ya "
                f"aparece en la fila {fila_de_camiseta[camiseta]}.",
            )
            continue
        fila_de_camiseta[camiseta] = fila

        ya_cargado = camisetas.get((equipo["id"], numero)) if equipo["id"] else None
        if ya_cargado is not None:
            if _normalizar(ya_cargado) == _normalizar(nombre):
                jugadores_repetidos += 1
                continue
            errores.agregar(
                "Jugadores",
                fila,
                f"La camiseta {numero} de «{equipo['nombre']}» ya es de "
                f"«{ya_cargado}». Si es un cambio, edítalo desde Jugadores en el admin.",
            )
            continue

        equipo.setdefault("jugadores", 0)
        equipo["jugadores"] += 1
        jugadores_nuevos.append(
            {"equipo": clave, "numero_camiseta": numero, "nombre": nombre}
        )

    if not filas_equipos and not filas_jugadores and errores.total == 0:
        errores.agregar("Archivo", None, "El archivo no tiene datos para cargar.")

    equipos_plan = sorted(
        plan_equipos.values(), key=lambda e: (e["categoria"], e["grupo"], e["nombre"])
    )
    return {
        "valido": errores.total == 0,
        "resumen": {
            "equipos_nuevos": sum(1 for e in equipos_plan if e["nuevo"]),
            "equipos_existentes": sum(1 for e in equipos_plan if not e["nuevo"]),
            "jugadores_nuevos": len(jugadores_nuevos),
            "jugadores_ya_cargados": jugadores_repetidos,
        },
        "equipos": [
            {
                "nombre": e["nombre"],
                "categoria": e["categoria"],
                "grupo": e["grupo"],
                "nuevo": e["nuevo"],
                "jugadores_nuevos": e.get("jugadores", 0),
            }
            for e in equipos_plan
        ],
        "errores": errores.lista,
        "total_errores": errores.total,
        "advertencias": advertencias,
        "_plan": {"equipos": plan_equipos, "jugadores": jugadores_nuevos},
    }


def _publico(resultado):
    return {k: v for k, v in resultado.items() if not k.startswith("_")}


def previsualizar(contenido):
    return {**_publico(analizar(contenido)), "importado": False}


def importar(contenido):
    """Guarda el archivo completo en una sola transacción, o nada si hay errores."""
    resultado = analizar(contenido)
    if not resultado["valido"]:
        raise ValidationError(
            message="El archivo tiene errores: corrígelos y vuelve a subirlo.",
            details=_publico(resultado),
        )

    plan = resultado["_plan"]
    try:
        ids = {}
        for clave, e in plan["equipos"].items():
            if e["nuevo"]:
                equipo = Equipo(nombre=e["nombre"], categoria=e["categoria"], grupo=e["grupo"])
                db.session.add(equipo)
                db.session.flush()
                ids[clave] = equipo.id
            else:
                ids[clave] = e["id"]
        db.session.add_all(
            Jugador(
                nombre=j["nombre"],
                numero_camiseta=j["numero_camiseta"],
                equipo_id=ids[j["equipo"]],
            )
            for j in plan["jugadores"]
        )
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ConflictError(
            "Alguien cargó datos al mismo tiempo y hubo un choque (por ejemplo, la "
            "misma camiseta). No se guardó nada: vuelve a subir el archivo."
        )

    return {**_publico(resultado), "importado": True}


# --- Plantilla -------------------------------------------------------------


_ENCABEZADO = Font(bold=True, color="FFFFFF")
_FONDO = PatternFill("solid", fgColor="0F1B2D")


def _preparar_hoja(hoja, encabezados, anchos):
    hoja.append(encabezados)
    for i, celda in enumerate(hoja[1]):
        celda.font = _ENCABEZADO
        celda.fill = _FONDO
        celda.alignment = Alignment(vertical="center")
        hoja.column_dimensions[celda.column_letter].width = anchos[i]
    hoja.freeze_panes = "A2"


def _lista_categorias(hoja, columna):
    lista = DataValidation(
        type="list",
        formula1='"' + ",".join(CATEGORIA_LABEL.values()) + '"',
        allow_blank=True,
        showErrorMessage=True,
        errorTitle="Categoría",
        error="Elige una categoría de la lista.",
    )
    hoja.add_data_validation(lista)
    lista.add(f"{columna}2:{columna}{MAX_FILAS_JUGADORES + 1}")


def generar_plantilla():
    libro = Workbook()

    instrucciones = libro.active
    instrucciones.title = "Instrucciones"
    instrucciones.column_dimensions["A"].width = 100
    lineas = [
        ("Carga de equipos y jugadores — Medellín Handball Cup", True),
        ("", False),
        ("1. En la hoja «Equipos» va una fila por equipo: nombre, categoría y grupo.", False),
        ("   Si el grupo todavía no se sabe, déjalo vacío: queda en el A y se cambia después.", False),
        ("2. En la hoja «Jugadores» va una fila por jugador: equipo, categoría, número y nombre.", False),
        ("   El equipo y la categoría tienen que estar escritos igual que en la hoja «Equipos».", False),
        ("3. La categoría se elige de la lista: " + ", ".join(CATEGORIA_LABEL.values()) + ".", False),
        ("4. En un mismo equipo no se puede repetir el número de camiseta.", False),
        ("5. En el admin, sube el archivo en Importar: primero se revisa sin guardar nada", False),
        ("   y te muestra los errores por hoja y fila. Solo se guarda cuando no hay errores.", False),
        ("", False),
        ("Puedes subir el archivo varias veces: lo que ya está cargado no se duplica.", False),
        ("No cambies los nombres de las hojas ni de las columnas.", False),
        ("", False),
        ("Ejemplo — hoja Equipos:   Club Itagüí | Cadete Masculino | A", False),
        ("Ejemplo — hoja Jugadores: Club Itagüí | Cadete Masculino | 7 | Juan Pérez", False),
    ]
    for texto, negrita in lineas:
        instrucciones.append([texto])
        if negrita:
            instrucciones.cell(row=instrucciones.max_row, column=1).font = Font(
                bold=True, size=14
            )

    equipos = libro.create_sheet("Equipos")
    _preparar_hoja(equipos, ["Equipo", "Categoría", "Grupo"], [40, 22, 10])
    _lista_categorias(equipos, "B")

    jugadores = libro.create_sheet("Jugadores")
    _preparar_hoja(jugadores, ["Equipo", "Categoría", "Número", "Nombre"], [40, 22, 10, 40])
    _lista_categorias(jugadores, "B")
    numero = DataValidation(
        type="whole",
        operator="greaterThan",
        formula1="0",
        allow_blank=True,
        showErrorMessage=True,
        errorTitle="Número",
        error="El número de camiseta es un entero mayor que 0.",
    )
    jugadores.add_data_validation(numero)
    numero.add(f"C2:C{MAX_FILAS_JUGADORES + 1}")

    salida = io.BytesIO()
    libro.save(salida)
    return salida.getvalue()
