from sqlalchemy import select
from datetime import datetime, timezone

from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import Evento, Jugador, Partido
from app.models.evento import TipoEventoEnum
from app.models.partido import EstadoPartidoEnum, TiempoEnum
from app.services.partido_service import get_partido_or_404
from app.utils.auth import actor_actual
from app.utils.constants import (
    EXCLUSIONES_PARA_DESCALIFICAR,
    MAX_AMONESTACIONES_JUGADOR,
    MAX_GOLES_POR_EQUIPO,
)
from app.utils.errors import ConflictError, NotFoundError, ValidationError


def list_eventos(partido_id):
    get_partido_or_404(partido_id)  # 404 si el partido no existe
    eventos = (
        Evento.vigentes()
        .filter_by(partido_id=partido_id)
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
    partido.goles_local = Evento.vigentes().filter_by(
        partido_id=partido.id,
        equipo_id=partido.equipo_local_id,
        tipo=TipoEventoEnum.GOL,
    ).count()
    partido.goles_visitante = Evento.vigentes().filter_by(
        partido_id=partido.id,
        equipo_id=partido.equipo_visitante_id,
        tipo=TipoEventoEnum.GOL,
    ).count()

    # El marcador al descanso también se deriva de los eventos una vez cerrado
    # el 1er tiempo. Antes quedaba congelado: si después se borraba o se
    # agregaba un gol del 1T (corrección en el 2T o acta reabierta), el 1T
    # seguía mostrando el valor viejo y el 2T —que es final menos 1T— podía
    # salir negativo.
    if partido.fin_t1 is not None:
        # Sin `tiempo` (actas anteriores a esa columna) cuenta como 1T, igual
        # que en partido_service.get_detalle.
        goles_t1 = Evento.vigentes().filter(
            Evento.partido_id == partido.id,
            Evento.tipo == TipoEventoEnum.GOL,
            db.or_(
                Evento.tiempo.is_(None),
                Evento.tiempo != TiempoEnum.SEGUNDO_TIEMPO.value,
            ),
        )
        partido.goles_local_t1 = goles_t1.filter_by(
            equipo_id=partido.equipo_local_id
        ).count()
        partido.goles_visita_t1 = goles_t1.filter_by(
            equipo_id=partido.equipo_visitante_id
        ).count()


def _resecuenciar_goles(partido_id, equipo_id):
    """Reasigna orden_en_equipo consecutivo (sin huecos) a los goles del equipo."""
    goles = (
        Evento.vigentes()
        .filter_by(
            partido_id=partido_id, equipo_id=equipo_id, tipo=TipoEventoEnum.GOL
        )
        .order_by(Evento.minuto.asc(), Evento.id.asc())
        .all()
    )
    for i, gol in enumerate(goles, start=1):
        gol.orden_en_equipo = i


def _jugador_descalificado(partido_id, jugador_id):
    """Un jugador con tarjeta roja queda descalificado el resto del partido."""
    if jugador_id is None:
        return False
    return (
        Evento.vigentes()
        .filter_by(
            partido_id=partido_id,
            jugador_id=jugador_id,
            tipo=TipoEventoEnum.TARJETA_ROJA,
        )
        .first()
        is not None
    )


def _evento_ya_registrado(partido_id, client_event_id):
    """Evento previo con la misma clave de idempotencia, si existe.

    OJO: esta es la ÚNICA consulta que mira también los eventos borrados, y es
    deliberado. Si el planillero anota un gol, lo borra, y recién entonces el
    reintento guardado en el celular llega al servidor, filtrar por vigentes
    devolvería "no existe" y el gol volvería a aparecer: el borrado se
    desharía solo. La pregunta que responde esta función no es "¿hay un gol?"
    sino "¿ya procesé este envío?", y la respuesta es sí aunque después lo
    hayan eliminado.
    """
    if not client_event_id:
        return None
    return Evento.query.filter_by(
        partido_id=partido_id, client_event_id=client_event_id
    ).first()


def _bloquear_partido(partido_id):
    """Toma el partido con candado de fila (Postgres; en SQLite no hace nada)
    hasta el commit. Los dos celulares de la mesa pueden anotar a la vez: sin
    esto, dos goles simultáneos contaban «n+1» cada uno y el marcador quedaba
    con un gol menos que los eventos."""
    # El candado se toma con un SELECT solo de la fila (sin los JOIN de equipos
    # que trae el modelo): Postgres no permite FOR UPDATE sobre un outer join.
    bloqueado = db.session.execute(
        select(Partido.id).where(Partido.id == partido_id).with_for_update()
    ).scalar_one_or_none()
    if bloqueado is None:
        raise NotFoundError(f"Partido {partido_id} no encontrado")
    partido = db.session.get(Partido, partido_id, populate_existing=True)
    return partido


def create_evento(data):
    partido = _bloquear_partido(data["partido_id"])
    # Se guarda aparte: tras un rollback la instancia queda expirada y leerle
    # .id dispararia un refresh contra una sesión que acaba de abortar.
    partido_id = partido.id

    # Idempotencia: si el celular reintenta (mala señal, doble toque) devolvemos
    # el evento que ya se guardó en vez de anotar el gol dos veces. Va ANTES de
    # cualquier validación de estado: un reintento que llega con el partido ya
    # finalizado sigue siendo el mismo evento, no un intento de editar el acta.
    repetido = _evento_ya_registrado(partido.id, data.get("client_event_id"))
    if repetido is not None:
        return {
            "evento": repetido.to_dict(auditoria=True),
            "partido": partido.to_dict(),
            "descalificado": False,
            "duplicado": True,
        }

    if partido.estado != EstadoPartidoEnum.EN_CURSO:
        raise ConflictError("Solo se pueden registrar eventos en partidos EN_CURSO")

    tipo = data["tipo"]
    minuto = data["minuto"]

    # En el descanso solo entra lo que pertenece al 1er tiempo: un registro que
    # quedó en la cola del celular sin señal y llega después de que se cerró la
    # mitad. Antes se rechazaba con 409, la cola lo marcaba como rechazado y el
    # gol se perdía del acta. Registrar algo NUEVO en el descanso sigue
    # bloqueado (la planilla tampoco lo permite).
    en_descanso = partido.etapa() == "DESCANSO"
    if en_descanso and minuto > partido.duracion_tiempo:
        raise ConflictError(
            "El partido está en descanso. Inicia el segundo tiempo para continuar."
        )

    equipo_id = data["equipo_id"]
    if equipo_id not in (partido.equipo_local_id, partido.equipo_visitante_id):
        raise ValidationError(
            details={"equipo_id": "El equipo no participa en este partido"}
        )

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

    jugador_id = data.get("jugador_id")
    if jugador_id is not None:
        jugador = db.session.get(Jugador, jugador_id)
        if jugador is None:
            raise NotFoundError(f"Jugador {jugador_id} no encontrado")
        if jugador.equipo_id != equipo_id:
            raise ValidationError(
                details={"jugador_id": "El jugador no pertenece al equipo indicado"}
            )
        # Disciplina: un jugador descalificado (roja) no puede tener más eventos.
        if _jugador_descalificado(partido.id, jugador_id):
            raise ConflictError(
                "El jugador está descalificado y no puede registrar más eventos"
            )
        # Disciplina: máximo 1 amonestación (amarilla) por jugador.
        if tipo == TipoEventoEnum.TARJETA_AMARILLA.value:
            amonestaciones = Evento.vigentes().filter_by(
                partido_id=partido.id,
                jugador_id=jugador_id,
                tipo=TipoEventoEnum.TARJETA_AMARILLA,
            ).count()
            if amonestaciones >= MAX_AMONESTACIONES_JUGADOR:
                raise ConflictError(
                    "El jugador ya tiene una amonestación en este partido"
                )

    # Disciplina: a la 3ª exclusión de 2min el jugador queda descalificado.
    descalificar_auto = False
    if tipo == TipoEventoEnum.EXCLUSION_2MIN.value and jugador_id is not None:
        exclusiones = Evento.vigentes().filter_by(
            partido_id=partido.id,
            jugador_id=jugador_id,
            tipo=TipoEventoEnum.EXCLUSION_2MIN,
        ).count()
        if exclusiones + 1 >= EXCLUSIONES_PARA_DESCALIFICAR:
            descalificar_auto = True

    orden = None
    if tipo == TipoEventoEnum.GOL.value:
        goles_equipo = Evento.vigentes().filter_by(
            partido_id=partido.id, equipo_id=equipo_id, tipo=TipoEventoEnum.GOL
        ).count()
        if goles_equipo >= MAX_GOLES_POR_EQUIPO:
            raise ConflictError(
                f"Límite de {MAX_GOLES_POR_EQUIPO} goles por equipo alcanzado"
            )
        orden = goles_equipo + 1

    # La mitad del evento. En el descanso solo llegan registros atrasados del
    # 1er tiempo (ver arriba), y tiempo_de_evento devuelve None en esa etapa.
    tiempo = (
        TiempoEnum.PRIMER_TIEMPO.value
        if en_descanso
        else partido.tiempo_de_evento(minuto)
    )

    usuario, rol = actor_actual()
    evento = Evento(
        partido_id=partido.id,
        jugador_id=jugador_id,
        equipo_id=equipo_id,
        tipo=tipo,
        minuto=minuto,
        tiempo=tiempo,
        orden_en_equipo=orden,
        client_event_id=data.get("client_event_id"),
        registrado_por=usuario,
        registrado_por_rol=rol,
    )

    try:
        db.session.add(evento)
        db.session.flush()
        if tipo == TipoEventoEnum.GOL.value:
            _recalcular_marcador(partido)
        if descalificar_auto:
            # Se agrega la descalificación (roja) que bloquea eventos futuros.
            db.session.add(
                Evento(
                    partido_id=partido.id,
                    jugador_id=jugador_id,
                    equipo_id=equipo_id,
                    tipo=TipoEventoEnum.TARJETA_ROJA.value,
                    minuto=minuto,
                    tiempo=tiempo,
                    # La roja la pone el sistema, pero como consecuencia de la
                    # exclusión que registró esta persona: se le atribuye a
                    # ella, no a nadie.
                    registrado_por=usuario,
                    registrado_por_rol=rol,
                )
            )
            db.session.flush()
        db.session.commit()
    except IntegrityError:
        # Carrera de idempotencia: dos reintentos del mismo envío llegaron a la
        # vez (mala señal + doble toque), los dos pasaron el chequeo de arriba
        # -que no es atómico- y el segundo choca contra
        # uq_evento_client_event_id. La restricción hizo su trabajo: el gol no
        # se duplicó. Devolver 500 acá sería lo peor de los dos mundos, porque
        # la cola del planillero trata los 5xx como reintentables y ese envio
        # quedaria reintentandose para siempre. Se responde lo ya guardado,
        # igual que el camino feliz.
        db.session.rollback()
        repetido = _evento_ya_registrado(partido_id, data.get("client_event_id"))
        if repetido is None:
            raise  # La integridad se rompió por otra cosa (FK, no nulo): que suba.
        return {
            "evento": repetido.to_dict(auditoria=True),
            "partido": get_partido_or_404(partido_id).to_dict(),
            "descalificado": False,
            "duplicado": True,
        }
    except Exception:
        db.session.rollback()
        raise

    return {
        "evento": evento.to_dict(auditoria=True),
        "partido": partido.to_dict(),
        "descalificado": descalificar_auto,
        "duplicado": False,
    }


def _exclusiones_vigentes(partido_id, jugador_id):
    return Evento.vigentes().filter_by(
        partido_id=partido_id, jugador_id=jugador_id, tipo=TipoEventoEnum.EXCLUSION_2MIN
    ).count()


def _roja_automatica_del_jugador(partido_id, jugador_id):
    """La roja que generó el sistema: la que va justo con una exclusión del
    mismo jugador y minuto (una roja directa a mano no tiene esa exclusión)."""
    rojas = Evento.vigentes().filter_by(
        partido_id=partido_id, jugador_id=jugador_id, tipo=TipoEventoEnum.TARJETA_ROJA
    ).order_by(Evento.id.asc())
    for roja in rojas:
        hay_exclusion = Evento.vigentes().filter(
            Evento.partido_id == partido_id,
            Evento.jugador_id == jugador_id,
            Evento.tipo == TipoEventoEnum.EXCLUSION_2MIN,
            Evento.minuto == roja.minuto,
            Evento.id < roja.id,
        ).first()
        if hay_exclusion is not None:
            return roja
    return None


def _pareja_automatica(evento):
    """La 3ª exclusión y la roja que el sistema generó con ella son UNA acción:
    se registran juntas (mismo jugador, mismo minuto, la roja justo después) y
    se borran o deshacen juntas. Antes «Deshacer» quitaba solo la roja y el
    jugador quedaba habilitado con 3 exclusiones (o al revés).

    Devuelve el otro evento de la pareja, o None si `evento` no es parte de una
    (una roja puesta a mano, una exclusión que no fue la que descalificó).
    """
    if evento.jugador_id is None:
        return None
    if _exclusiones_vigentes(evento.partido_id, evento.jugador_id) < EXCLUSIONES_PARA_DESCALIFICAR:
        return None
    base = Evento.vigentes().filter(
        Evento.partido_id == evento.partido_id,
        Evento.jugador_id == evento.jugador_id,
        Evento.minuto == evento.minuto,
    )
    if evento.tipo == TipoEventoEnum.EXCLUSION_2MIN:
        # Con 3 exclusiones, borrar CUALQUIERA deja 2: la roja automática ya no
        # corresponde (sea la de este minuto o la de la exclusión que descalificó).
        if _exclusiones_vigentes(evento.partido_id, evento.jugador_id) != EXCLUSIONES_PARA_DESCALIFICAR:
            return None
        propia = (
            base.filter(Evento.tipo == TipoEventoEnum.TARJETA_ROJA, Evento.id > evento.id)
            .order_by(Evento.id.asc())
            .first()
        )
        return propia or _roja_automatica_del_jugador(evento.partido_id, evento.jugador_id)
    if evento.tipo == TipoEventoEnum.TARJETA_ROJA:
        return (
            base.filter(Evento.tipo == TipoEventoEnum.EXCLUSION_2MIN, Evento.id < evento.id)
            .order_by(Evento.id.desc())
            .first()
        )
    return None


def delete_evento(evento_id):
    """Marca el evento como eliminado. NO borra la fila.

    Deja de contar para marcador, goleadores y disciplina, pero queda el
    registro de qué se eliminó, cuándo y quién: es lo que permite resolver una
    impugnación al final del torneo. Ver Evento.vigentes().
    """
    evento = get_evento_or_404(evento_id)
    partido = _bloquear_partido(evento.partido_id)

    if evento.eliminado:
        raise ConflictError("Este evento ya fue eliminado")

    if partido.estado != EstadoPartidoEnum.EN_CURSO:
        raise ConflictError("Solo se pueden eliminar eventos de partidos EN_CURSO")

    era_gol = evento.tipo == TipoEventoEnum.GOL
    equipo_id = evento.equipo_id
    usuario, rol = actor_actual()
    pareja = _pareja_automatica(evento)

    try:
        ahora = datetime.now(timezone.utc)
        for e in (evento, pareja):
            if e is None:
                continue
            e.eliminado_en = ahora
            e.eliminado_por = usuario
            e.eliminado_por_rol = rol
        db.session.flush()
        if era_gol:
            # Después de marcarlo, no antes: ambos recuentos parten de
            # vigentes(), así que el gol eliminado ya no suma.
            _resecuenciar_goles(partido.id, equipo_id)
            _recalcular_marcador(partido)
        db.session.commit()
    except Exception:
        db.session.rollback()
        raise

    return {
        "deleted": evento_id,
        # Si se fue también la otra mitad de «3ª exclusión + roja automática».
        "deleted_tambien": pareja.id if pareja else None,
        "partido": partido.to_dict(),
    }


def deshacer_ultimo_evento(partido_id):
    """Elimina el evento más reciente que registró QUIEN PIDE deshacer.

    La mesa tiene dos planilleros anotando a la vez. Con "el último evento del
    partido" el botón Deshacer de uno podía borrar lo que acababa de anotar el
    otro. Sin usuario identificable (llamadas internas, tests sin token) se
    mantiene el comportamiento anterior.
    """
    partido = get_partido_or_404(partido_id)
    if partido.estado != EstadoPartidoEnum.EN_CURSO:
        raise ConflictError("Solo se puede deshacer en partidos EN_CURSO")
    consulta = Evento.vigentes().filter_by(partido_id=partido_id)
    usuario, _rol = actor_actual()
    if usuario is not None:
        consulta = consulta.filter(Evento.registrado_por == usuario)
    ultimo = consulta.order_by(Evento.id.desc()).first()
    if ultimo is None:
        raise NotFoundError("No hay eventos registrados por ti para deshacer")
    return delete_evento(ultimo.id)
