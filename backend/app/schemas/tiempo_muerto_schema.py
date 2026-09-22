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

    # Ver evento_schema: idempotencia para los reintentos desde la cancha.
    client_event_id = data.get("client_event_id")
    if client_event_id in (None, ""):
        cleaned["client_event_id"] = None
    elif not isinstance(client_event_id, str) or len(client_event_id) > 64:
        errors["client_event_id"] = "Debe ser un texto de hasta 64 caracteres"
    else:
        cleaned["client_event_id"] = client_event_id

    if errors:
        raise ValidationError(details=errors)
    return cleaned
