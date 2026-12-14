from app.models.evento import TipoEventoEnum
from app.models.partido import TIEMPOS_VALIDOS
from app.schemas import require_json
from app.utils.constants import TIPOS_EVENTO_VALIDOS
from app.utils.errors import ValidationError


def _validate_id(value, field, errors, requerido=True):
    if value is None:
        if requerido:
            errors[field] = f"{field} es obligatorio"
        return None
    if isinstance(value, bool) or not isinstance(value, int) or value <= 0:
        errors[field] = f"{field} debe ser un entero positivo"
        return None
    return value


def _validate_client_event_id(value, errors):
    if value is None or value == "":
        return None
    if not isinstance(value, str) or len(value) > 64:
        errors["client_event_id"] = "Debe ser un texto de hasta 64 caracteres"
        return None
    return value


def validate_create(data):
    data = require_json(data)
    errors = {}
    cleaned = {}

    cleaned["partido_id"] = _validate_id(data.get("partido_id"), "partido_id", errors)
    cleaned["equipo_id"] = _validate_id(data.get("equipo_id"), "equipo_id", errors)

    tipo = data.get("tipo")
    if tipo not in TIPOS_EVENTO_VALIDOS:
        errors["tipo"] = f"Tipo inválido. Valores permitidos: {TIPOS_EVENTO_VALIDOS}"
    else:
        cleaned["tipo"] = tipo

    minuto = data.get("minuto")
    if isinstance(minuto, bool) or not isinstance(minuto, int) or minuto < 0:
        errors["minuto"] = "minuto debe ser un entero >= 0"
    else:
        cleaned["minuto"] = minuto

    # jugador_id es obligatorio para GOL, opcional para tarjetas
    jugador_requerido = tipo == TipoEventoEnum.GOL.value
    cleaned["jugador_id"] = _validate_id(
        data.get("jugador_id"), "jugador_id", errors, requerido=jugador_requerido
    )

    # Clave de idempotencia opcional: la genera el celular del planillero para
    # que un reintento tras un corte de red no duplique el evento.
    cleaned["client_event_id"] = _validate_client_event_id(
        data.get("client_event_id"), errors
    )

    # Mitad en que se tocó el evento en la planilla. Opcional (las colas
    # guardadas por versiones viejas no la traen); sirve para que un registro
    # atrasado del 1er tiempo no quede en el 2do.
    tiempo = data.get("tiempo")
    if tiempo is not None:
        if tiempo not in TIEMPOS_VALIDOS:
            errors["tiempo"] = f"Valores permitidos: {TIEMPOS_VALIDOS}"
        else:
            cleaned["tiempo"] = tiempo

    if errors:
        raise ValidationError(details=errors)
    return cleaned
