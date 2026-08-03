from datetime import datetime, timezone

from app.extensions import db
from app.models import Evento, Partido, TiempoMuerto
from app.models.partido import EstadoPartidoEnum
from app.services.equipo_service import get_equipo_or_404
from app.utils.constants import TRANSICIONES_ESTADO
from app.utils.errors import ConflictError, NotFoundError, ValidationError


def _now():
    return datetime.now(timezone.utc)


def list_partidos(categoria=None, estado=None, fecha=None, public=False):
    query = Partido.query
    if categoria:
        query = query.filter(Partido.categoria == categoria)
    if estado:
        query = query.filter(Partido.estado == estado)
    if fecha is not None:
        query = query.filter(Partido.fecha == fecha)
    partidos = query.order_by(Partido.fecha.asc(), Partido.hora.asc()).all()
    return [p.to_dict(public=public) for p in partidos]


def get_partido_or_404(partido_id):
    partido = db.session.get(Partido, partido_id)
    if partido is None:
        raise NotFoundError(f"Partido {partido_id} no encontrado")
    return partido


def get_partido(partido_id, public=False):
    return get_partido_or_404(partido_id).to_dict(public=public)


def create_partido(data):
    get_equipo_or_404(data["equipo_local_id"])
    get_equipo_or_404(data["equipo_visitante_id"])

    partido = Partido(
        equipo_local_id=data["equipo_local_id"],
        equipo_visitante_id=data["equipo_visitante_id"],
        fecha=data["fecha"],
        hora=data["hora"],
        cancha=data["cancha"],
        categoria=data["categoria"],
        fase=data["fase"],
        estado=data.get("estado", "PROGRAMADO"),
        goles_local=data.get("goles_local", 0),
        goles_visitante=data.get("goles_visitante", 0),
    )
    db.session.add(partido)
    db.session.commit()
    return partido.to_dict()


def update_partido(partido_id, data):
    partido = get_partido_or_404(partido_id)

    nuevo_local = data.get("equipo_local_id", partido.equipo_local_id)
    nuevo_visitante = data.get("equipo_visitante_id", partido.equipo_visitante_id)

    if nuevo_local == nuevo_visitante:
        raise ValidationError(
            details={
                "equipo_visitante_id": "El equipo local y visitante deben ser distintos"
            }
        )

    if "equipo_local_id" in data:
        get_equipo_or_404(nuevo_local)
    if "equipo_visitante_id" in data:
        get_equipo_or_404(nuevo_visitante)

    if "estado" in data:
        _validar_transicion_estado(partido, data["estado"])

    for field, value in data.items():
        setattr(partido, field, value)
    db.session.commit()
    return partido.to_dict()


def _validar_transicion_estado(partido, nuevo_estado):
    """Bloquea transiciones de estado no permitidas (ej: FINALIZADO -> EN_CURSO)."""
    actual = getattr(partido.estado, "value", partido.estado)
    if nuevo_estado == actual:
        return
    permitidas = TRANSICIONES_ESTADO.get(actual, set())
    if nuevo_estado not in permitidas:
        raise ConflictError(
            f"Transición de estado no permitida: {actual} -> {nuevo_estado}"
        )


def delete_partido(partido_id):
    partido = get_partido_or_404(partido_id)
    db.session.delete(partido)
    db.session.commit()


# --- Flujo de estado / cronómetro del acta -------------------------------

def iniciar_partido(partido_id):
    partido = get_partido_or_404(partido_id)
    if partido.estado != EstadoPartidoEnum.PROGRAMADO:
        raise ConflictError("Solo se puede iniciar un partido PROGRAMADO")
    partido.estado = EstadoPartidoEnum.EN_CURSO
    partido.inicio_t1 = _now()
    db.session.commit()
    return partido.to_dict()


def fin_primer_tiempo(partido_id):
    partido = get_partido_or_404(partido_id)
    if partido.estado != EstadoPartidoEnum.EN_CURSO or not partido.inicio_t1:
        raise ConflictError("El primer tiempo no está en curso")
    if partido.fin_t1:
        raise ConflictError("El primer tiempo ya finalizó")
    partido.fin_t1 = _now()
    db.session.commit()
    return partido.to_dict()


def iniciar_segundo_tiempo(partido_id):
    partido = get_partido_or_404(partido_id)
    if not partido.fin_t1:
        raise ConflictError("Primero debe finalizar el primer tiempo")
    if partido.inicio_t2:
        raise ConflictError("El segundo tiempo ya inició")
    partido.inicio_t2 = _now()
    db.session.commit()
    return partido.to_dict()


def finalizar_partido(partido_id, observaciones=None):
    partido = get_partido_or_404(partido_id)
    if partido.estado != EstadoPartidoEnum.EN_CURSO:
        raise ConflictError("Solo se puede finalizar un partido EN_CURSO")
    ahora = _now()
    if not partido.fin_t1:
        partido.fin_t1 = ahora
    if not partido.fin_t2:
        partido.fin_t2 = ahora
    partido.estado = EstadoPartidoEnum.FINALIZADO
    if observaciones is not None:
        partido.observaciones = observaciones
    db.session.commit()
    return partido.to_dict()


def get_acta(partido_id):
    """Acta completa (admin): partido + eventos + tiempos muertos, sin filtros."""
    partido = get_partido_or_404(partido_id)
    eventos = (
        Evento.query.filter_by(partido_id=partido_id)
        .order_by(Evento.minuto.asc(), Evento.id.asc())
        .all()
    )
    tiempos_muertos = (
        TiempoMuerto.query.filter_by(partido_id=partido_id)
        .order_by(TiempoMuerto.minuto.asc())
        .all()
    )
    return {
        "partido": partido.to_dict(public=False),
        "eventos": [e.to_dict() for e in eventos],
        "tiempos_muertos": [tm.to_dict() for tm in tiempos_muertos],
    }
