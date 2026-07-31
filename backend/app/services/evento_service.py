from app.extensions import db
from app.models import Evento, Jugador
from app.models.evento import TipoEventoEnum
from app.models.partido import EstadoPartidoEnum
from app.services.partido_service import get_partido_or_404
from app.utils.errors import ConflictError, NotFoundError, ValidationError


def list_eventos(partido_id):
    get_partido_or_404(partido_id)  # 404 si el partido no existe
    eventos = (
        Evento.query.filter_by(partido_id=partido_id)
        .order_by(Evento.minuto.asc(), Evento.id.asc())
        .all()
    )
    return [e.to_dict() for e in eventos]


def get_evento_or_404(evento_id):
    evento = db.session.get(Evento, evento_id)
    if evento is None:
        raise NotFoundError(f"Evento {evento_id} no encontrado")
    return evento


def _recalcular_marcador(partido):
    """Recalcula el marcador contando los goles registrados (fuente de verdad)."""
    partido.goles_local = Evento.query.filter_by(
        partido_id=partido.id,
        equipo_id=partido.equipo_local_id,
        tipo=TipoEventoEnum.GOL,
    ).count()
    partido.goles_visitante = Evento.query.filter_by(
        partido_id=partido.id,
        equipo_id=partido.equipo_visitante_id,
        tipo=TipoEventoEnum.GOL,
    ).count()


def create_evento(data):
    partido = get_partido_or_404(data["partido_id"])

    if partido.estado != EstadoPartidoEnum.EN_CURSO:
        raise ConflictError(
            "Solo se pueden registrar eventos en partidos EN_CURSO"
        )

    equipo_id = data["equipo_id"]
    if equipo_id not in (partido.equipo_local_id, partido.equipo_visitante_id):
        raise ValidationError(
            details={"equipo_id": "El equipo no participa en este partido"}
        )

    jugador_id = data.get("jugador_id")
    if jugador_id is not None:
        jugador = db.session.get(Jugador, jugador_id)
        if jugador is None:
            raise NotFoundError(f"Jugador {jugador_id} no encontrado")
        if jugador.equipo_id != equipo_id:
            raise ValidationError(
                details={"jugador_id": "El jugador no pertenece al equipo indicado"}
            )

    evento = Evento(
        partido_id=partido.id,
        jugador_id=jugador_id,
        equipo_id=equipo_id,
        tipo=data["tipo"],
        minuto=data["minuto"],
    )

    try:
        db.session.add(evento)
        db.session.flush()
        if data["tipo"] == TipoEventoEnum.GOL.value:
            _recalcular_marcador(partido)
        db.session.commit()
    except Exception:
        db.session.rollback()
        raise

    return {"evento": evento.to_dict(), "partido": partido.to_dict()}


def delete_evento(evento_id):
    evento = get_evento_or_404(evento_id)
    partido = evento.partido

    if partido.estado != EstadoPartidoEnum.EN_CURSO:
        raise ConflictError(
            "Solo se pueden eliminar eventos de partidos EN_CURSO"
        )

    try:
        db.session.delete(evento)
        db.session.flush()
        _recalcular_marcador(partido)
        db.session.commit()
    except Exception:
        db.session.rollback()
        raise

    return {"deleted": evento_id, "partido": partido.to_dict()}
