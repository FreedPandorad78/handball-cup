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
        # Finalizar requiere planillero y árbitros: se hace por /finalizar.
        if data["estado"] == EstadoPartidoEnum.FINALIZADO.value:
            raise ConflictError(
                "Para finalizar usa la planilla (requiere planillero y árbitros)."
            )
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

ACCION_INVALIDA = "No se puede completar esta acción en el estado actual del partido."


def iniciar_partido(partido_id):
    partido = get_partido_or_404(partido_id)
    if partido.estado != EstadoPartidoEnum.PROGRAMADO:
        raise ConflictError(ACCION_INVALIDA)
    partido.estado = EstadoPartidoEnum.EN_CURSO
    if not partido.inicio_t1:
        partido.inicio_t1 = _now()
    db.session.commit()
    return partido.to_dict()


# Endpoints legados de tiempos (se conservan por compatibilidad; la UI ya no
# los usa). No bloquean el flujo principal PROGRAMADO -> EN_CURSO -> FINALIZADO.
def fin_primer_tiempo(partido_id):
    partido = get_partido_or_404(partido_id)
    if partido.estado != EstadoPartidoEnum.EN_CURSO:
        raise ConflictError(ACCION_INVALIDA)
    partido.fin_t1 = _now()
    db.session.commit()
    return partido.to_dict()


def iniciar_segundo_tiempo(partido_id):
    partido = get_partido_or_404(partido_id)
    if partido.estado != EstadoPartidoEnum.EN_CURSO:
        raise ConflictError(ACCION_INVALIDA)
    partido.inicio_t2 = _now()
    db.session.commit()
    return partido.to_dict()


def finalizar_partido(partido_id, planillero_nombre, observaciones=None):
    partido = get_partido_or_404(partido_id)
    if partido.estado != EstadoPartidoEnum.EN_CURSO:
        raise ConflictError(
            "No se puede finalizar: el partido no está en curso."
        )
    if not planillero_nombre or not planillero_nombre.strip():
        raise ValidationError(
            details={"planillero_nombre": "El nombre del planillero es obligatorio"}
        )
    if len(partido.arbitros) != 2:
        raise ConflictError(
            "Debes asignar los 2 árbitros del partido antes de finalizar."
        )
    ahora = _now()
    if not partido.fin_t1:
        partido.fin_t1 = ahora
    if not partido.fin_t2:
        partido.fin_t2 = ahora
    partido.estado = EstadoPartidoEnum.FINALIZADO
    partido.planillero_nombre = planillero_nombre.strip()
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


def _nombres_jugadores(eventos):
    from app.models import Jugador

    ids = {e.jugador_id for e in eventos if e.jugador_id is not None}
    if not ids:
        return {}
    filas = Jugador.query.filter(Jugador.id.in_(ids)).all()
    return {j.id: j.nombre for j in filas}


def get_detalle(partido_id, public=False):
    """
    Detalle de partido para público y admin.
    - FINALIZADO (o admin): devuelve todo (marcador, timeline, goleadores,
      sanciones, árbitros, planillero, observaciones).
    - PROGRAMADO/EN_CURSO para el público: solo metadata, sin marcador/eventos.
    """
    partido = get_partido_or_404(partido_id)
    finalizado = partido.estado == EstadoPartidoEnum.FINALIZADO
    disponible = finalizado or not public

    if not disponible:
        return {
            "partido": partido.to_dict(public=True),
            "disponible": False,
            "eventos": [],
            "tiempos_muertos": [],
            "goleadores": [],
            "sanciones": [],
        }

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
    nombres = _nombres_jugadores(eventos)

    # Goleadores del partido, agrupados por jugador.
    conteo = {}
    for e in eventos:
        if e.tipo.value == "GOL" and e.jugador_id is not None:
            key = e.jugador_id
            if key not in conteo:
                conteo[key] = {
                    "jugador_id": e.jugador_id,
                    "nombre_jugador": nombres.get(e.jugador_id, f"Jugador #{e.jugador_id}"),
                    "equipo_id": e.equipo_id,
                    "goles": 0,
                }
            conteo[key]["goles"] += 1
    goleadores = sorted(conteo.values(), key=lambda g: g["goles"], reverse=True)

    sanciones = [
        {
            **e.to_dict(),
            "nombre_jugador": nombres.get(e.jugador_id) if e.jugador_id else None,
        }
        for e in eventos
        if e.tipo.value in ("TARJETA_AMARILLA", "TARJETA_ROJA")
    ]

    return {
        # Para público FINALIZADO, to_dict(public=True) ya muestra el marcador.
        "partido": partido.to_dict(public=public),
        "disponible": True,
        "eventos": [e.to_dict() for e in eventos],
        "tiempos_muertos": [tm.to_dict() for tm in tiempos_muertos],
        "goleadores": goleadores,
        "sanciones": sanciones,
    }
