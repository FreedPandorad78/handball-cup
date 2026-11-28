from app.utils.fases import GRUPO_FASE_FINAL, es_fase_de_grupos
from datetime import datetime

from app.schemas import require_json, limitar_largo
from app.utils.constants import CATEGORIAS_VALIDAS, ESTADOS_VALIDOS
from app.utils.errors import ValidationError

DURACION_MIN = 5
DURACION_MAX = 45


def _validate_int_id(value, field, errors):
    if isinstance(value, bool) or not isinstance(value, int) or value <= 0:
        errors[field] = f"{field} debe ser un entero positivo"
        return None
    return value


def _validate_goles(value, field, errors):
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        errors[field] = f"{field} debe ser un entero >= 0"
        return None
    return value


def _validate_fields(data, errors, partial):
    cleaned = {}

    if "equipo_local_id" in data or not partial:
        local = _validate_int_id(data.get("equipo_local_id"), "equipo_local_id", errors)
        if local is not None:
            cleaned["equipo_local_id"] = local

    if "equipo_visitante_id" in data or not partial:
        visitante = _validate_int_id(
            data.get("equipo_visitante_id"), "equipo_visitante_id", errors
        )
        if visitante is not None:
            cleaned["equipo_visitante_id"] = visitante

    if (
        cleaned.get("equipo_local_id") is not None
        and cleaned.get("equipo_visitante_id") is not None
        and cleaned["equipo_local_id"] == cleaned["equipo_visitante_id"]
    ):
        errors["equipo_visitante_id"] = (
            "El equipo local y visitante deben ser distintos"
        )

    if "fecha" in data or not partial:
        fecha = data.get("fecha")
        try:
            cleaned["fecha"] = datetime.strptime(fecha, "%Y-%m-%d").date()
        except (ValueError, TypeError):
            errors["fecha"] = "fecha es obligatoria con formato YYYY-MM-DD"
        else:
            if not 2000 <= cleaned["fecha"].year <= 2100:
                errors["fecha"] = "Revisa el año de la fecha."
                cleaned.pop("fecha")

    if "hora" in data or not partial:
        hora = data.get("hora")
        try:
            cleaned["hora"] = datetime.strptime(hora, "%H:%M").time()
        except (ValueError, TypeError):
            errors["hora"] = "hora es obligatoria con formato HH:MM"

    if "cancha" in data or not partial:
        cancha = data.get("cancha")
        if not isinstance(cancha, str) or not cancha.strip():
            errors["cancha"] = "La cancha es obligatoria"
        else:
            cleaned["cancha"] = cancha.strip()

    if "categoria" in data or not partial:
        categoria = data.get("categoria")
        if categoria not in CATEGORIAS_VALIDAS:
            errors["categoria"] = (
                f"Categoría inválida. Valores permitidos: {CATEGORIAS_VALIDAS}"
            )
        else:
            cleaned["categoria"] = categoria

    if "fase" in data or not partial:
        fase = data.get("fase")
        if not isinstance(fase, str) or not fase.strip():
            errors["fase"] = "La fase es obligatoria (ej: GRUPOS, SEMIFINAL, FINAL)"
        else:
            cleaned["fase"] = fase.strip()

    if "grupo" in data or not partial:
        grupo = data.get("grupo")
        fase_partido = cleaned.get("fase", data.get("fase"))
        if isinstance(fase_partido, str) and fase_partido.strip() and not es_fase_de_grupos(fase_partido):
            # Fase final: no es de ningún grupo (los equipos vienen de grupos distintos).
            cleaned["grupo"] = GRUPO_FASE_FINAL
        elif not isinstance(grupo, str) or not grupo.strip():
            errors["grupo"] = "El grupo es obligatorio (ej: A, B)"
        else:
            cleaned["grupo"] = grupo.strip().upper()

    # Minutos de cada tiempo. Opcional: si no llega, el partido queda con 30
    # (el default del modelo). Mismo rango que el generador del fixture.
    if "duracion_tiempo" in data:
        duracion = data.get("duracion_tiempo")
        if (
            isinstance(duracion, bool)
            or not isinstance(duracion, int)
            or not DURACION_MIN <= duracion <= DURACION_MAX
        ):
            errors["duracion_tiempo"] = (
                f"Los minutos de cada tiempo van de {DURACION_MIN} a {DURACION_MAX}"
            )
        else:
            cleaned["duracion_tiempo"] = duracion

    if "estado" in data:
        estado = data.get("estado")
        if estado not in ESTADOS_VALIDOS:
            errors["estado"] = (
                f"Estado inválido. Valores permitidos: {ESTADOS_VALIDOS}"
            )
        else:
            cleaned["estado"] = estado

    if "goles_local" in data:
        goles = _validate_goles(data.get("goles_local"), "goles_local", errors)
        if goles is not None:
            cleaned["goles_local"] = goles

    if "goles_visitante" in data:
        goles = _validate_goles(data.get("goles_visitante"), "goles_visitante", errors)
        if goles is not None:
            cleaned["goles_visitante"] = goles

    limitar_largo(cleaned, errors, {'cancha': 100, 'fase': 50, 'grupo': 10})
    return cleaned


def validate_create(data):
    data = require_json(data)
    errors = {}
    cleaned = _validate_fields(data, errors, partial=False)
    # Un partido nace PROGRAMADO y 0-0. Aceptar estado o goles al crear
    # permitía dar de alta un FINALIZADO 9-0 sin acta, sin árbitros ni mesa,
    # que igual sumaba en la tabla de posiciones.
    if cleaned.get("estado", "PROGRAMADO") != "PROGRAMADO":
        errors["estado"] = (
            "Un partido se crea PROGRAMADO; se inicia y finaliza desde la planilla"
        )
    for campo in ("goles_local", "goles_visitante"):
        if cleaned.get(campo):
            errors[campo] = "El marcador se calcula desde los goles del acta"
    cleaned.pop("estado", None)
    cleaned.pop("goles_local", None)
    cleaned.pop("goles_visitante", None)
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


def parse_filtro_fecha(value):
    """Valida el filtro ?fecha=YYYY-MM-DD de los listados públicos."""
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except (ValueError, TypeError):
        raise ValidationError(details={"fecha": "El filtro fecha debe ser YYYY-MM-DD"})
