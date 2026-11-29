from datetime import date

from app.schemas import is_valid_url, require_json, limitar_largo
from app.utils.constants import CATEGORIAS_VALIDAS
from app.utils.errors import ValidationError

ANIO_MIN = 2000
ANIO_MAX = date.today().year + 1


def _validate_fields(data, errors, partial):
    cleaned = {}

    if "anio" in data or not partial:
        anio = data.get("anio")
        if isinstance(anio, bool) or not isinstance(anio, int):
            errors["anio"] = "El año es obligatorio y debe ser un entero"
        elif anio < ANIO_MIN or anio > ANIO_MAX:
            errors["anio"] = f"El año debe estar entre {ANIO_MIN} y {ANIO_MAX}"
        else:
            cleaned["anio"] = anio

    if "titulo" in data or not partial:
        titulo = data.get("titulo")
        if not isinstance(titulo, str) or not titulo.strip():
            errors["titulo"] = "El título es obligatorio"
        else:
            cleaned["titulo"] = titulo.strip()

    if "image_url" in data or not partial:
        image_url = data.get("image_url")
        if not is_valid_url(image_url):
            errors["image_url"] = "image_url es obligatoria y debe ser una URL válida"
        else:
            cleaned["image_url"] = image_url

    if "descripcion" in data:
        descripcion = data.get("descripcion")
        if descripcion in (None, ""):
            cleaned["descripcion"] = None
        elif not isinstance(descripcion, str):
            errors["descripcion"] = "La descripción debe ser texto"
        else:
            cleaned["descripcion"] = descripcion.strip()

    if "categoria" in data:
        categoria = data.get("categoria")
        if categoria in (None, ""):
            cleaned["categoria"] = None
        elif categoria not in CATEGORIAS_VALIDAS:
            errors["categoria"] = f"Valores permitidos: {CATEGORIAS_VALIDAS}"
        else:
            cleaned["categoria"] = categoria

    limitar_largo(cleaned, errors, {'titulo': 150, 'descripcion': 500})
    return cleaned


def validate_create(data):
    data = require_json(data)
    errors = {}
    cleaned = _validate_fields(data, errors, partial=False)
    if errors:
        raise ValidationError(details=errors)
    return cleaned


def validate_update(data):
    data = require_json(data)
    errors = {}
    cleaned = _validate_fields(data, errors, partial=True)
    if errors:
        raise ValidationError(details=errors)
    if not cleaned:
        raise ValidationError(details={"_": "No se enviaron campos para actualizar"})
    return cleaned


def parse_filtro_anio(value):
    try:
        return int(value)
    except (ValueError, TypeError):
        raise ValidationError(details={"anio": "El filtro anio debe ser un entero"})
