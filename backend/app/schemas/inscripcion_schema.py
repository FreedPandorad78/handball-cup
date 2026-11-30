"""Validación de la inscripción. Los mensajes los lee el entrenador: van en
lenguaje simple y dicen qué hacer, no solo qué está mal."""

import re
import unicodedata
from datetime import date

from app.models.inscripcion import TipoDocumentoEnum, TipoPersonaEnum
from app.schemas import require_json
from app.utils.constants import CATEGORIAS_VALIDAS, MIN_PASSWORD_PLANILLERO
from app.utils.errors import ValidationError

TIPOS_DOCUMENTO = [t.value for t in TipoDocumentoEnum]
TIPOS_PERSONA = [t.value for t in TipoPersonaEnum]
FOTOS_VALIDAS = ("cara", "documento", "reverso")

_CORREO = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
# Documentos colombianos: solo números. Pasaporte y «otro» (documentos de otros
# países) admiten letras, pero llevan al menos un número.
_DOCUMENTO_NUMERICO = {"TI": (5, 11), "CC": (5, 11), "RC": (5, 11), "CE": (4, 12)}
_DOCUMENTO_ALFANUMERICO = re.compile(r"^(?=.*\d)[A-Z0-9]{4,20}$")
_NOMBRE_DOCUMENTO = {
    "TI": "La tarjeta de identidad",
    "CC": "La cédula",
    "RC": "El registro civil",
    "CE": "La cédula de extranjería",
}
# Palabras de solo letras (con tildes, ñ, etc.), unidas por espacio, guion o
# apóstrofo: «María José», «Pérez-Gómez», «O'Neill». Sin números ni símbolos.
_NOMBRE_PERSONA = re.compile(r"^[^\W\d_]+(?:[ '\-][^\W\d_]+)*$")
MAX_CAMISETA = 99
EDAD_MAXIMA = 90  # solo para atajar fechas mal escritas (p. ej. año 1900)


def _texto(data, campo, errors, *, obligatorio=True, minimo=1, maximo=150, etiqueta=None):
    valor = data.get(campo)
    etiqueta = etiqueta or campo
    if valor is None or (isinstance(valor, str) and not valor.strip()):
        if obligatorio:
            errors[campo] = f"Escribe {etiqueta}."
        return None
    if not isinstance(valor, str):
        errors[campo] = f"{etiqueta.capitalize()} no es válido."
        return None
    limpio = " ".join(valor.split())
    if len(limpio) < minimo:
        errors[campo] = f"{etiqueta.capitalize()} es muy corto."
    elif len(limpio) > maximo:
        errors[campo] = f"{etiqueta.capitalize()} no puede pasar de {maximo} caracteres."
    else:
        return limpio
    return None


def _nombre_persona(data, errors, etiqueta):
    """Nombre y apellido de una persona: solo letras, al menos dos palabras."""
    nombre = _texto(data, "nombre", errors, minimo=3, maximo=100, etiqueta=etiqueta)
    if not nombre:
        return None
    # NFC: algunos teclados mandan la tilde como un carácter aparte.
    nombre = unicodedata.normalize("NFC", nombre).replace("’", "'")
    if any(c.isdigit() for c in nombre):
        errors["nombre"] = "El nombre no lleva números. Escribe solo letras."
    elif not _NOMBRE_PERSONA.match(nombre):
        errors["nombre"] = "Escribe solo letras, sin símbolos."
    elif len(nombre.split()) < 2:
        errors["nombre"] = "Escribe el nombre y el apellido."
    else:
        return nombre
    return None


def _lanzar_si_hay(errors):
    if errors:
        raise ValidationError(details=errors)


# --- Registro del entrenador -------------------------------------------------


ERROR_TELEFONO = "Escribe tu número de WhatsApp (solo números)."
ERROR_TELEFONO_SIN_MAS = (
    "Escribe el número con + y el indicativo del país, "
    "por ejemplo +57 300 123 4567 si es de Colombia."
)


def validar_camiseta(numero, errors, campo="numero_camiseta"):
    """Número de camiseta opcional: None/"" = sin número; si no, 1..MAX_CAMISETA."""
    if numero is None or numero == "":
        return None
    if isinstance(numero, bool) or not isinstance(numero, int) or not 1 <= numero <= MAX_CAMISETA:
        errors[campo] = f"El número de camiseta va de 1 a {MAX_CAMISETA}, o déjalo vacío."
        return None
    return numero


def validar_telefono(valor):
    """Devuelve (telefono, error). El WhatsApp sirve para escribirle al
    entrenador y desde el número solo no se sabe de qué país es, así que
    TODOS lo escriben con + y el indicativo, también los colombianos:
    «+57 300 123 4567» -> «+573001234567». «00» al inicio cuenta como +.
    """
    if not isinstance(valor, str):
        return None, ERROR_TELEFONO
    limpio = re.sub(r"[^\d+]", "", valor.strip())
    if limpio.startswith("00"):
        limpio = "+" + limpio[2:]
    if not limpio or "+" in limpio[1:]:
        return None, ERROR_TELEFONO
    if not limpio.startswith("+"):
        return None, ERROR_TELEFONO_SIN_MAS if len(limpio) >= 7 else ERROR_TELEFONO

    digitos = limpio[1:]
    if not digitos.isdigit() or not 8 <= len(digitos) <= 15:
        return None, ERROR_TELEFONO
    if digitos.startswith("57") and len(digitos) != 12:
        return None, "Revisa el número: después del +57 van 10 cifras."
    return limpio, None


def normalizar_telefono(valor):
    """El teléfono limpio, o None si no sirve (ver validar_telefono)."""
    return validar_telefono(valor)[0]


def _datos_cuenta_entrenador(data, errors, cleaned, quien):
    """Nombre, WhatsApp, correo y contraseña: lo mismo pide el registro público
    y la cuenta que crea la gestión a nombre del entrenador."""
    nombre = _nombre_persona(data, errors, quien)
    if nombre:
        cleaned["nombre"] = nombre

    telefono, error_telefono = validar_telefono(data.get("telefono"))
    if error_telefono:
        errors["telefono"] = error_telefono
    else:
        cleaned["telefono"] = telefono

    correo = (data.get("correo") or "").strip().lower() if isinstance(data.get("correo"), str) else ""
    if not _CORREO.match(correo) or len(correo) > 80:
        errors["correo"] = "Escribe un correo válido, por ejemplo nombre@gmail.com."
    else:
        cleaned["correo"] = correo

    password = data.get("password")
    if not isinstance(password, str) or len(password) < MIN_PASSWORD_PLANILLERO:
        errors["password"] = f"La contraseña debe tener al menos {MIN_PASSWORD_PLANILLERO} caracteres."
    else:
        cleaned["password"] = password


def validate_registro(data):
    data = require_json(data)
    errors = {}
    cleaned = {}
    _datos_cuenta_entrenador(data, errors, cleaned, "tu nombre completo")

    codigo = data.get("codigo")
    if not isinstance(codigo, str) or not codigo.strip():
        errors["codigo"] = "Escribe el código del torneo que te dio la organización."
    else:
        cleaned["codigo"] = codigo

    if data.get("acepta_politica") is not True:
        errors["acepta_politica"] = "Debes aceptar la política de privacidad para continuar."

    _lanzar_si_hay(errors)
    return cleaned


def validate_entrenador_por_gestion(data):
    """La gestión crea la cuenta de un entrenador que no pudo hacerlo solo
    (plan B). Sin código del torneo: quien la crea ya está autenticado."""
    data = require_json(data)
    errors = {}
    cleaned = {}
    _datos_cuenta_entrenador(data, errors, cleaned, "el nombre completo del entrenador")
    _lanzar_si_hay(errors)
    return cleaned


# --- Configuración (abrir/cerrar, código) ------------------------------------


# Reglas de la inscripción editables desde el panel: (mínimo, máximo, nombre).
REGLAS = {
    "min_jugadores": (1, 30, "Mínimo de jugadores"),
    "max_jugadores": (1, 30, "Máximo de jugadores"),
    "max_asistentes": (0, 10, "Máximo de asistentes"),
    "max_inscripciones": (1, 50, "Equipos por cuenta"),
}


def validate_config(data):
    data = require_json(data)
    errors, cleaned = {}, {}
    if "abiertas" in data:
        if not isinstance(data["abiertas"], bool):
            errors["abiertas"] = "Debe ser verdadero o falso."
        else:
            cleaned["abiertas"] = data["abiertas"]
    if "codigo" in data:
        codigo = data["codigo"]
        if codigo is None or (isinstance(codigo, str) and not codigo.strip()):
            cleaned["codigo"] = None
        elif not isinstance(codigo, str) or not re.match(r"^[A-Za-z0-9-]{4,40}$", codigo.strip()):
            errors["codigo"] = "El código lleva de 4 a 40 letras, números o guiones, sin espacios."
        else:
            cleaned["codigo"] = codigo.strip()
    for campo, (minimo, maximo, nombre) in REGLAS.items():
        if campo in data:
            valor = data[campo]
            if isinstance(valor, bool) or not isinstance(valor, int) or not minimo <= valor <= maximo:
                errors[campo] = f"{nombre}: un número de {minimo} a {maximo}."
            else:
                cleaned[campo] = valor
    if "anio_edicion" in data:
        anio = data["anio_edicion"]
        if anio is not None and (not isinstance(anio, int) or not 2000 <= anio <= 2100):
            errors["anio_edicion"] = "Año inválido."
        else:
            cleaned["anio_edicion"] = anio
    _lanzar_si_hay(errors)
    if not cleaned:
        raise ValidationError(details={"_": "No se enviaron campos para actualizar"})
    return cleaned


# --- Inscripción (equipo) ----------------------------------------------------


def validate_inscripcion(data, partial=False):
    data = require_json(data)
    errors, cleaned = {}, {}
    if "nombre_equipo" in data or not partial:
        nombre = _texto(data, "nombre_equipo", errors, minimo=2, maximo=100, etiqueta="el nombre del equipo")
        if nombre:
            cleaned["nombre_equipo"] = nombre
    if "categoria" in data or not partial:
        if data.get("categoria") not in CATEGORIAS_VALIDAS:
            errors["categoria"] = "Elige la categoría del equipo."
        else:
            cleaned["categoria"] = data["categoria"]
    _lanzar_si_hay(errors)
    if partial and not cleaned:
        raise ValidationError(details={"_": "No se enviaron campos para actualizar"})
    return cleaned


# --- Personas (jugador, entrenador, asistente) --------------------------------


def normalizar_documento(valor):
    """«1.020.345-6» -> «10203456»: para comparar sin depender de cómo se tipeó."""
    if valor is None:
        return ""
    return re.sub(r"[\s.\-]", "", str(valor)).upper()


def error_documento(tipo, numero):
    """Mensaje si el número (ya normalizado) no sirve para ese tipo; None si sirve."""
    if not numero:
        return "Escribe el número del documento."
    if tipo in _DOCUMENTO_NUMERICO:
        minimo, maximo = _DOCUMENTO_NUMERICO[tipo]
        if not numero.isdigit():
            return f"{_NOMBRE_DOCUMENTO[tipo]} lleva solo números, sin letras."
        if not minimo <= len(numero) <= maximo:
            return f"{_NOMBRE_DOCUMENTO[tipo]} lleva de {minimo} a {maximo} números. Revísalo."
        return None
    if not _DOCUMENTO_ALFANUMERICO.match(numero):
        return "Escribe el número del documento: de 4 a 20 letras y números, con al menos un número."
    return None


def _fecha_nacimiento(valor, errors):
    if not isinstance(valor, str):
        errors["fecha_nacimiento"] = "Elige la fecha de nacimiento."
        return None
    try:
        fecha = date.fromisoformat(valor)
    except ValueError:
        errors["fecha_nacimiento"] = "La fecha de nacimiento no es válida."
        return None
    hoy = date.today()
    if fecha >= hoy:
        errors["fecha_nacimiento"] = "La fecha de nacimiento no puede ser hoy ni en el futuro."
    elif hoy.year - fecha.year > EDAD_MAXIMA:
        errors["fecha_nacimiento"] = "Revisa el año de nacimiento."
    else:
        return fecha
    return None


def validate_persona(data, tipo_actual=None, documento_actual=None):
    """Alta (tipo_actual=None) o edición parcial de una persona.

    En la edición el tipo no cambia: un jugador no se vuelve asistente; se
    borra y se agrega de nuevo. `documento_actual` es (tipo, número) de la
    persona, para validar el número contra el tipo aunque llegue solo uno.
    """
    data = require_json(data)
    partial = tipo_actual is not None
    errors, cleaned = {}, {}

    tipo = tipo_actual
    if not partial:
        tipo = data.get("tipo")
        if tipo not in TIPOS_PERSONA:
            errors["tipo"] = "Indica si es jugador, entrenador o asistente."
        else:
            cleaned["tipo"] = tipo

    if "nombre" in data or not partial:
        nombre = _nombre_persona(data, errors, "el nombre completo")
        if nombre:
            cleaned["nombre"] = nombre

    if "tipo_documento" in data or not partial:
        if data.get("tipo_documento") not in TIPOS_DOCUMENTO:
            errors["tipo_documento"] = "Elige el tipo de documento."
        else:
            cleaned["tipo_documento"] = data["tipo_documento"]

    tipo_doc_actual, numero_actual = documento_actual or (None, None)
    if "numero_documento" in data or "tipo_documento" in data or not partial:
        tipo_doc = cleaned.get("tipo_documento", tipo_doc_actual)
        if "numero_documento" in data or not partial:
            numero = normalizar_documento(data.get("numero_documento"))
        else:
            numero = numero_actual or ""
        # Si el tipo es inválido ya hay error ahí; el número se mira igual
        # con la regla general para no esconder un segundo problema.
        if "tipo_documento" not in errors:
            mensaje = error_documento(tipo_doc, numero)
            if mensaje:
                errors["numero_documento"] = mensaje
            elif "numero_documento" in data or not partial:
                cleaned["numero_documento"] = numero

    if "fecha_nacimiento" in data or not partial:
        fecha = _fecha_nacimiento(data.get("fecha_nacimiento"), errors)
        if fecha:
            cleaned["fecha_nacimiento"] = fecha

    es_jugador = tipo == TipoPersonaEnum.JUGADOR.value
    if es_jugador and "numero_camiseta" in data:
        # Opcional: en balonmano el número cambia; se puede poner después.
        numero = validar_camiseta(data.get("numero_camiseta"), errors)
        if "numero_camiseta" not in errors:
            cleaned["numero_camiseta"] = numero
    elif not es_jugador and data.get("numero_camiseta") is not None:
        errors["numero_camiseta"] = "Solo los jugadores llevan número de camiseta."

    _lanzar_si_hay(errors)
    if partial and not cleaned:
        raise ValidationError(details={"_": "No se enviaron campos para actualizar"})
    return cleaned


# --- Revisión del organizador ----------------------------------------------------

MAX_OBSERVACION = 1000


def _observacion(valor, campo, errors):
    if valor is None:
        return None
    if not isinstance(valor, str):
        errors[campo] = "La observación debe ser texto."
        return None
    limpio = valor.strip()
    if len(limpio) > MAX_OBSERVACION:
        errors[campo] = f"La observación no puede pasar de {MAX_OBSERVACION} caracteres."
        return None
    return limpio or None


def validate_observar(data):
    """`{observacion, personas: [{id, observacion}]}`: qué tiene que corregir el
    entrenador. Al menos una de las dos, para que sepa qué hacer."""
    data = require_json(data)
    errors = {}
    general = _observacion(data.get("observacion"), "observacion", errors)

    personas = {}
    lista = data.get("personas") or []
    if not isinstance(lista, list):
        errors["personas"] = "Debe ser una lista."
        lista = []
    for item in lista:
        if not isinstance(item, dict) or isinstance(item.get("id"), bool) or not isinstance(item.get("id"), int):
            errors["personas"] = "Cada persona lleva su id."
            continue
        texto = _observacion(item.get("observacion"), "personas", errors)
        if texto:
            personas[item["id"]] = texto

    if not errors and not general and not personas:
        errors["observacion"] = "Escribe qué tiene que corregir el entrenador."
    _lanzar_si_hay(errors)
    return {"observacion": general, "personas": personas}


def validate_aprobar(data):
    """`{grupo?}`: grupo del equipo dentro de su categoría (por defecto «A»)."""
    data = require_json(data) if data is not None else {}
    grupo = data.get("grupo", "A")
    if grupo is None or (isinstance(grupo, str) and not grupo.strip()):
        grupo = "A"
    if not isinstance(grupo, str) or not re.match(r"^[A-Za-z0-9]{1,10}$", grupo.strip()):
        raise ValidationError(details={"grupo": "El grupo lleva de 1 a 10 letras o números (por ejemplo «A»)."})
    return {"grupo": grupo.strip().upper()}


def validate_camisetas(data):
    """`{jugadores: [{id, numero_camiseta}]}` → `{id: numero o None}`.

    Números del equipo ya aprobado; vacío/null = sin número («s/n»).
    """
    data = require_json(data)
    filas = data.get("jugadores")
    if not isinstance(filas, list) or not filas or len(filas) > 100:
        raise ValidationError(details={"jugadores": "Envía la lista de jugadores con sus números."})
    cambios = {}
    errors = {}
    for fila in filas:
        jid = fila.get("id") if isinstance(fila, dict) else None
        if isinstance(jid, bool) or not isinstance(jid, int) or jid in cambios:
            raise ValidationError(details={"jugadores": "Hay un jugador inválido o repetido en la lista."})
        cambios[jid] = validar_camiseta(fila.get("numero_camiseta"), errors, campo=str(jid))
    _lanzar_si_hay(errors)
    return cambios
