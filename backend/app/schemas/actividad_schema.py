from datetime import datetime

from app.models.actividad import TipoActividadEnum
from app.schemas import require_json, limitar_largo
from app.utils.errors import ValidationError

TIPOS_VALIDOS = [t.value for t in TipoActividadEnum]


def _parse_hora(valor, field, errors, requerido):
    if valor in (None, ""):
        if requerido:
            errors[field] = f"{field} es obligatoria (HH:MM)"
        return None
    try:
        return datetime.strptime(valor, "%H:%M").time()
    except (ValueError, TypeError):
        errors[field] = f"{field} debe tener formato HH:MM"
        return None


def _validate_fields(data, errors, partial):
    cleaned = {}

    if "titulo" in data or not partial:
        titulo = data.get("titulo")
        if not isinstance(titulo, str) or not titulo.strip():
            errors["titulo"] = "El título es obligatorio"
        else:
            cleaned["titulo"] = titulo.strip()

    if "fecha" in data or not partial:
        fecha = data.get("fecha")
        try:
            cleaned["fecha"] = datetime.strptime(fecha, "%Y-%m-%d").date()
        except (ValueError, TypeError):
            errors["fecha"] = "fecha es obligatoria (YYYY-MM-DD)"

    if "hora_inicio" in data or not partial:
        h = _parse_hora(data.get("hora_inicio"), "hora_inicio", errors, True)
        if h is not None:
            cleaned["hora_inicio"] = h

    if "hora_fin" in data:
        h = _parse_hora(data.get("hora_fin"), "hora_fin", errors, False)
        cleaned["hora_fin"] = h

    if "tipo" in data or not partial:
        tipo = data.get("tipo")
        if tipo not in TIPOS_VALIDOS:
            errors["tipo"] = f"Tipo inválido. Permitidos: {TIPOS_VALIDOS}"
        else:
            cleaned["tipo"] = tipo

    if "descripcion" in data:
        desc = data.get("descripcion")
        cleaned["descripcion"] = desc.strip() if isinstance(desc, str) and desc.strip() else None

    if "ubicacion" in data:
        ub = data.get("ubicacion")
        cleaned["ubicacion"] = ub.strip() if isinstance(ub, str) and ub.strip() else None

    if "visible" in data:
        cleaned["visible"] = bool(data.get("visible"))

    limitar_largo(cleaned, errors, {'titulo': 150, 'descripcion': 500, 'ubicacion': 150})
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


def parse_filtro_fecha(valor):
    try:
        return datetime.strptime(valor, "%Y-%m-%d").date()
    except (ValueError, TypeError):
        raise ValidationError(details={"fecha": "El filtro fecha debe ser YYYY-MM-DD"})
