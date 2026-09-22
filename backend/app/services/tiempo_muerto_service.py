from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import TiempoMuerto
from app.models.partido import EstadoPartidoEnum
from app.services.partido_service import get_partido_or_404
from app.utils.constants import MAX_TIEMPOS_MUERTOS
from app.utils.errors import ConflictError, ValidationError


def _ya_registrado(partido_id, client_event_id):
    """Tiempo muerto previo con la misma clave de idempotencia, si existe."""
    if not client_event_id:
        return None
    return TiempoMuerto.query.filter_by(
        partido_id=partido_id, client_event_id=client_event_id
    ).first()


def create_tiempo_muerto(data):
    partido = get_partido_or_404(data["partido_id"])
    # Ver evento_service: tras un rollback la instancia queda expirada.
    partido_id = partido.id

    # Ver evento_service.create_evento: un reintento devuelve lo ya guardado.
    client_event_id = data.get("client_event_id")
    repetido = _ya_registrado(partido.id, client_event_id)
    if repetido is not None:
        return repetido.to_dict()

    if partido.estado != EstadoPartidoEnum.EN_CURSO:
        raise ConflictError(
            "Solo se pueden pedir tiempos muertos en partidos EN_CURSO"
        )

    equipo_id = data["equipo_id"]
    if equipo_id not in (partido.equipo_local_id, partido.equipo_visitante_id):
        raise ValidationError(
            details={"equipo_id": "El equipo no participa en este partido"}
        )

    minuto = data["minuto"]
    limite_minuto = partido.minuto_maximo()
    if minuto > limite_minuto:
        etapa = "el 1er tiempo" if partido.etapa() == "PRIMER_TIEMPO" else "el partido"
        raise ValidationError(
            details={
                "minuto": (
                    f"El minuto {minuto} no existe en {etapa}: "
                    f"el máximo es {limite_minuto}"
                )
            }
        )

    usados = TiempoMuerto.query.filter_by(
        partido_id=partido.id, equipo_id=equipo_id
    ).count()
    if usados >= MAX_TIEMPOS_MUERTOS:
        raise ConflictError(
            f"El equipo ya usó sus {MAX_TIEMPOS_MUERTOS} tiempos muertos"
        )

    tm = TiempoMuerto(
        partido_id=partido.id,
        equipo_id=equipo_id,
        numero=usados + 1,
        minuto=minuto,
        client_event_id=client_event_id,
    )
    try:
        db.session.add(tm)
        db.session.commit()
    except IntegrityError:
        # Misma carrera que en evento_service.create_evento: el chequeo de
        # idempotencia no es atómico y uq_tm_client_event_id atrapó el
        # duplicado. Se devuelve el que sí quedó guardado.
        db.session.rollback()
        repetido = _ya_registrado(partido_id, client_event_id)
        if repetido is None:
            raise
        return repetido.to_dict()
    return tm.to_dict()
