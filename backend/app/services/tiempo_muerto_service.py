from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import TiempoMuerto
from app.models.partido import EstadoPartidoEnum
from app.services.partido_service import get_partido_or_404
from app.utils.constants import MAX_TIEMPOS_MUERTOS
from app.utils.errors import ConflictError, ValidationError
from app.utils.fases import es_fase_de_grupos

# Reglamento del torneo (punto 7): en la fase de grupos cada equipo tiene un
# tiempo muerto por tiempo. En la fase final rige el de la IHF (3 por partido).
MAX_TM_GRUPOS_POR_TIEMPO = 1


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
        raise ValidationError(
            details={"minuto": f"Revisa el minuto: {minuto} no es válido (máximo {limite_minuto})."}
        )

    usados = TiempoMuerto.query.filter_by(
        partido_id=partido.id, equipo_id=equipo_id
    ).count()
    if usados >= MAX_TIEMPOS_MUERTOS:
        raise ConflictError(
            f"El equipo ya usó sus {MAX_TIEMPOS_MUERTOS} tiempos muertos"
        )
    if es_fase_de_grupos(partido.fase):
        # Holgado a propósito: no se sabe con certeza en qué mitad quedó un
        # tiempo muerto que llegó tarde por falta de señal, así que solo se
        # frena lo que seguro rompe el reglamento: más de 1 en el 1er tiempo
        # o más de 2 en el partido.
        tope = MAX_TM_GRUPOS_POR_TIEMPO * (
            1 if partido.tiempo_actual() == "PRIMER_TIEMPO" else 2
        )
        if usados >= tope:
            # Un reintento del mismo tiempo muerto (llegó dos veces por la
            # señal) no es uno nuevo: se devuelve el guardado, no un rechazo.
            ya = client_event_id and TiempoMuerto.query.filter_by(
                partido_id=partido.id, client_event_id=client_event_id
            ).first()
            if ya:
                return ya.to_dict()
            raise ConflictError(
                "En la fase de grupos cada equipo tiene 1 tiempo muerto por "
                "tiempo, y este equipo ya lo usó."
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


def delete_tiempo_muerto(tm_id):
    """Quita un tiempo muerto anotado por error y renumera los del equipo.

    Solo con el partido EN_CURSO (en juego o con el acta reabierta para
    corregirla): un acta cerrada no se toca sin reabrirla.
    """
    tm = db.session.get(TiempoMuerto, tm_id)
    if tm is None:
        from app.utils.errors import NotFoundError

        raise NotFoundError("Tiempo muerto no encontrado")
    partido = get_partido_or_404(tm.partido_id)
    if partido.estado != EstadoPartidoEnum.EN_CURSO:
        raise ConflictError(
            "El acta está cerrada: reábrela para quitar un tiempo muerto."
        )
    equipo_id = tm.equipo_id
    db.session.delete(tm)
    db.session.flush()
    restantes = (
        TiempoMuerto.query.filter_by(partido_id=partido.id, equipo_id=equipo_id)
        .order_by(TiempoMuerto.numero.asc(), TiempoMuerto.id.asc())
        .all()
    )
    for i, t in enumerate(restantes, 1):
        t.numero = i
    db.session.commit()
    return {"id": tm_id, "eliminado": True}
