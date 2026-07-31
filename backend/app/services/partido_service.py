from app.extensions import db
from app.models import Partido
from app.services.equipo_service import get_equipo_or_404
from app.utils.constants import TRANSICIONES_ESTADO
from app.utils.errors import ConflictError, NotFoundError, ValidationError


def list_partidos(categoria=None, estado=None, fecha=None):
    query = Partido.query
    if categoria:
        query = query.filter(Partido.categoria == categoria)
    if estado:
        query = query.filter(Partido.estado == estado)
    if fecha is not None:
        query = query.filter(Partido.fecha == fecha)
    partidos = query.order_by(Partido.fecha.asc(), Partido.hora.asc()).all()
    return [p.to_dict() for p in partidos]


def get_partido_or_404(partido_id):
    partido = db.session.get(Partido, partido_id)
    if partido is None:
        raise NotFoundError(f"Partido {partido_id} no encontrado")
    return partido


def get_partido(partido_id):
    return get_partido_or_404(partido_id).to_dict()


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
