from app.schemas import require_json
from app.utils.errors import ValidationError


def _validate_id(value, field, errors):
    if isinstance(value, bool) or not isinstance(value, int) or value <= 0:
        errors[field] = f"{field} debe ser un entero positivo"
        return None
    return value


def validate_create(data):
    data = require_json(data)
    errors = {}
    cleaned = {}

    cleaned["partido_id"] = _validate_id(data.get("partido_id"), "partido_id", errors)
    cleaned["equipo_id"] = _validate_id(data.get("equipo_id"), "equipo_id", errors)

    minuto = data.get("minuto")
    if isinstance(minuto, bool) or not isinstance(minuto, int) or minuto < 0:
        errors["minuto"] = "minuto debe ser un entero >= 0"
    else:
        cleaned["minuto"] = minuto

    if errors:
        raise ValidationError(details=errors)
    return cleaned
