from app.models.equipo import CategoriaEnum
from app.schemas import is_valid_url, require_json
from app.utils.errors import ValidationError

CATEGORIAS_VALIDAS = [c.value for c in CategoriaEnum]


def _validate_fields(data, errors, partial):
    cleaned = {}

    if "nombre" in data or not partial:
        nombre = data.get("nombre")
        if not isinstance(nombre, str) or not nombre.strip():
            errors["nombre"] = "El nombre es obligatorio y no puede estar vacío"
        else:
            cleaned["nombre"] = nombre.strip()

    if "categoria" in data or not partial:
        categoria = data.get("categoria")
        if categoria not in CATEGORIAS_VALIDAS:
            errors["categoria"] = (
                f"Categoría inválida. Valores permitidos: {CATEGORIAS_VALIDAS}"
            )
        else:
            cleaned["categoria"] = categoria

    if "logo_url" in data:
        logo_url = data.get("logo_url")
        if logo_url in (None, ""):
            cleaned["logo_url"] = None
        elif not is_valid_url(logo_url):
            errors["logo_url"] = "El logo_url no tiene un formato de URL válido"
        else:
            cleaned["logo_url"] = logo_url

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
