from app.schemas import is_valid_url, require_json, limitar_largo
from app.utils.errors import ValidationError


def _validate_int_positivo(value, field, errors):
    if isinstance(value, bool) or not isinstance(value, int):
        errors[field] = f"{field} debe ser un número entero"
        return None
    if value <= 0:
        errors[field] = f"{field} debe ser un entero positivo"
        return None
    return value


def _validate_fields(data, errors, partial):
    cleaned = {}

    if "nombre" in data or not partial:
        nombre = data.get("nombre")
        if not isinstance(nombre, str) or not nombre.strip():
            errors["nombre"] = "El nombre es obligatorio y no puede estar vacío"
        else:
            cleaned["nombre"] = nombre.strip()

    # Opcional: null (o "") deja al jugador sin número («s/n»).
    if "numero_camiseta" in data:
        valor = data.get("numero_camiseta")
        if valor is None or valor == "":
            cleaned["numero_camiseta"] = None
        else:
            numero = _validate_int_positivo(valor, "numero_camiseta", errors)
            if numero is not None:
                cleaned["numero_camiseta"] = numero

    if "equipo_id" in data or not partial:
        equipo_id = _validate_int_positivo(data.get("equipo_id"), "equipo_id", errors)
        if equipo_id is not None:
            cleaned["equipo_id"] = equipo_id

    if "foto_url" in data:
        foto_url = data.get("foto_url")
        if foto_url in (None, ""):
            cleaned["foto_url"] = None
        elif not is_valid_url(foto_url):
            errors["foto_url"] = "El foto_url no tiene un formato de URL válido"
        else:
            cleaned["foto_url"] = foto_url

    limitar_largo(cleaned, errors, {'nombre': 150})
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
