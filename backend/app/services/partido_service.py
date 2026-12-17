import os
from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy.orm import joinedload, selectinload

from app.extensions import db
from app.models import Evento, Partido, PartidoPlanillero, TiempoMuerto
from app.models.partido import MARCA_ACTA_REABIERTA, EstadoPartidoEnum
from app.services.equipo_service import get_equipo_or_404
from app.utils.auth import exigir_acceso_al_partido
from app.utils.demo import solo_reales
from app.utils.fases import es_fase_de_grupos
from app.utils.constants import TRANSICIONES_ESTADO
from app.config import ConfigError
from app.utils.errors import ConflictError, NotFoundError, ValidationError


def _now():
    return datetime.now(timezone.utc)


def list_partidos(
    categoria=None,
    estado=None,
    fecha=None,
    grupo=None,
    public=False,
    planillero_id=None,
):
    query = solo_reales(Partido.query, Partido)
    if planillero_id is not None:
        # Los partidos de la mesa de este planillero. Incluye los que todavía no
        # tienen mesa asignada, por el mismo motivo que exigir_acceso_al_partido
        # los deja pasar: si no, el planillero abre la app y no ve nada.
        asignados = db.session.query(PartidoPlanillero.partido_id).filter_by(
            planillero_id=planillero_id
        )
        con_mesa = db.session.query(PartidoPlanillero.partido_id).distinct()
        query = query.filter(
            db.or_(Partido.id.in_(asignados), ~Partido.id.in_(con_mesa))
        )
    if categoria:
        query = query.filter(Partido.categoria == categoria)
    if grupo:
        query = query.filter(Partido.grupo == grupo)
    if estado:
        query = query.filter(Partido.estado == estado)
    if fecha is not None:
        query = query.filter(Partido.fecha == fecha)
    # to_dict() serializa ambos equipos, los árbitros y la mesa. Sin esto cada
    # partido dispara sus propias consultas: listar el fixture completo pasaba
    # de 52 queries. Los equipos van con joinedload (uno a uno) y las
    # colecciones con selectinload, que las trae en una consulta aparte en vez
    # de multiplicar filas en un producto cartesiano.
    partidos = (
        query.options(
            joinedload(Partido.equipo_local),
            joinedload(Partido.equipo_visitante),
            selectinload(Partido.arbitros),
            selectinload(Partido.planilleros_asignados).joinedload(
                PartidoPlanillero.planillero
            ),
        )
        .order_by(Partido.fecha.asc(), Partido.hora.asc())
        .all()
    )
    return [p.to_dict(public=public) for p in partidos]


def get_partido_or_404(partido_id):
    partido = db.session.get(Partido, partido_id)
    if partido is None:
        raise NotFoundError(f"Partido {partido_id} no encontrado")
    return partido


def get_partido_autorizado(partido_id):
    """Partido cuya acta puede tocar quien hace la petición (404 o 403 si no)."""
    partido = get_partido_or_404(partido_id)
    exigir_acceso_al_partido(partido)
    return partido


def get_partido(partido_id, public=False):
    return get_partido_or_404(partido_id).to_dict(public=public)


def _valor(v):
    """Normaliza enums/strings a texto comparable (sin espacios, en mayúsculas)."""
    v = getattr(v, "value", v)
    return v.strip().upper() if isinstance(v, str) else v


def validar_inscripcion_equipos(local, visitante, categoria, grupo=None):
    """Confirma que ambos equipos estén inscritos en la categoría/grupo/edición
    del partido. Cada motivo devuelve un error específico, para que el mensaje
    diga exactamente qué está mal y en cuál de los dos equipos.

    Se valida siempre en el backend, filtre o no el frontend.
    """
    errores = {}
    categoria = _valor(categoria)
    grupo = _valor(grupo)

    # --- Categoría ---
    for equipo, campo, etiqueta in (
        (local, "equipo_local_id", "local"),
        (visitante, "equipo_visitante_id", "visitante"),
    ):
        if _valor(equipo.categoria) != categoria:
            errores[campo] = (
                f"El equipo {etiqueta} «{equipo.nombre}» está inscrito en "
                f"{_valor(equipo.categoria)}, no en {categoria}"
            )

    # --- Grupo (solo si el partido define uno) ---
    if grupo and not errores:
        for equipo, campo, etiqueta in (
            (local, "equipo_local_id", "local"),
            (visitante, "equipo_visitante_id", "visitante"),
        ):
            if _valor(equipo.grupo) != grupo:
                errores[campo] = (
                    f"El equipo {etiqueta} «{equipo.nombre}» pertenece al "
                    f"Grupo {_valor(equipo.grupo)}, no al Grupo {grupo}"
                )

    # --- Edición: ambos equipos deben ser de la misma (si ambos la declaran) ---
    if not errores:
        a_local, a_visit = local.anio_edicion, visitante.anio_edicion
        if a_local is not None and a_visit is not None and a_local != a_visit:
            errores["equipo_visitante_id"] = (
                f"Los equipos son de ediciones distintas: «{local.nombre}» de "
                f"{a_local} y «{visitante.nombre}» de {a_visit}"
            )

    if errores:
        raise ValidationError(details=errores)


def _validar_cancha_libre(fecha, hora, cancha, excluir_id=None):
    """Dos partidos en la misma cancha, el mismo día y a la misma hora es
    siempre un error de digitación. El generador del fixture ya lo evitaba;
    crear o mover un partido a mano, no. Solo cuentan los partidos reales."""
    if not (fecha and hora and cancha):
        return
    candidatos = Partido.query.filter(
        Partido.fecha == fecha, Partido.hora == hora, Partido.origen.is_(None)
    ).all()
    clave = " ".join(cancha.lower().split())
    for otro in candidatos:
        if otro.id != excluir_id and " ".join((otro.cancha or "").lower().split()) == clave:
            local = otro.equipo_local.nombre if otro.equipo_local else "?"
            visita = otro.equipo_visitante.nombre if otro.equipo_visitante else "?"
            raise ConflictError(
                f"A esa hora ya está «{local} vs {visita}» en la cancha {otro.cancha}. "
                "Cambia la hora o la cancha."
            )


def create_partido(data):
    if data["equipo_local_id"] == data["equipo_visitante_id"]:
        raise ValidationError(
            details={
                "equipo_visitante_id": "El equipo local y visitante deben ser distintos"
            }
        )

    local = get_equipo_or_404(data["equipo_local_id"])
    visitante = get_equipo_or_404(data["equipo_visitante_id"])

    validar_inscripcion_equipos(
        local, visitante, data["categoria"],
        # En la fase final los equipos vienen de grupos distintos (A1 vs B2).
        data.get("grupo") if es_fase_de_grupos(data.get("fase")) else None,
    )

    _validar_cancha_libre(data["fecha"], data["hora"], data["cancha"])

    partido = Partido(
        equipo_local_id=data["equipo_local_id"],
        equipo_visitante_id=data["equipo_visitante_id"],
        fecha=data["fecha"],
        hora=data["hora"],
        cancha=data["cancha"],
        categoria=data["categoria"],
        grupo=data["grupo"],
        fase=data["fase"],
        duracion_tiempo=data.get("duracion_tiempo", 30),
        estado=EstadoPartidoEnum.PROGRAMADO,
        goles_local=0,
        goles_visitante=0,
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

    # El marcador NO se escribe a mano: se deriva de los eventos registrados.
    # Permitirlo dejaba el partido con un marcador que no coincidía con su acta
    # (posiciones leen goles_local; goleadores y detalle leen los eventos).
    if "goles_local" in data or "goles_visitante" in data:
        raise ConflictError(
            "El marcador no se edita directamente: se calcula desde los goles "
            "registrados en la planilla. Para corregirlo, reabre el acta "
            "(POST /partidos/<id>/reabrir) y ajusta los eventos."
        )

    _validar_cambio_de_cruce(partido, data)
    if {"fecha", "hora", "cancha"} & data.keys():
        _validar_cancha_libre(
            data.get("fecha", partido.fecha),
            data.get("hora", partido.hora),
            data.get("cancha", partido.cancha),
            excluir_id=partido.id,
        )

    # La duración define los minutos de la planilla y el reloj del acta: una
    # vez iniciado el partido ya no se cambia (los eventos quedarían rotulados
    # con la mitad equivocada). Si llega el mismo valor, no cuenta como cambio.
    if (
        "duracion_tiempo" in data
        and data["duracion_tiempo"] != partido.duracion_tiempo
        and _valor(partido.estado) != EstadoPartidoEnum.PROGRAMADO.value
    ):
        raise ConflictError(
            "Los minutos de cada tiempo solo se cambian antes de iniciar el partido."
        )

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


CAMPOS_DE_CRUCE = ("equipo_local_id", "equipo_visitante_id", "categoria", "grupo")


def _validar_cambio_de_cruce(partido, data):
    """Equipos, categoría y grupo definen QUIÉN juega el partido.

    Solo se pueden cambiar mientras el partido esté PROGRAMADO y sin acta:
    después, los goles y sanciones quedarían colgando de un equipo que ya no
    juega ese partido. Y al cambiarlos se revalida la inscripción igual que al
    crear (antes el PUT dejaba poner un equipo de otra categoría).

    Los campos que llegan con el mismo valor no cuentan como cambio: el
    formulario del admin manda todo junto.
    """
    actual = {
        "equipo_local_id": partido.equipo_local_id,
        "equipo_visitante_id": partido.equipo_visitante_id,
        "categoria": partido.categoria,
        "grupo": partido.grupo,
    }
    cambiados = [
        c for c in CAMPOS_DE_CRUCE
        if c in data and _valor(data[c]) != _valor(actual[c])
    ]
    if not cambiados:
        return

    estado = _valor(partido.estado)
    con_acta = (
        Evento.query.filter_by(partido_id=partido.id).count()
        or TiempoMuerto.query.filter_by(partido_id=partido.id).count()
    )
    if estado != EstadoPartidoEnum.PROGRAMADO.value or con_acta:
        raise ConflictError(
            "No se pueden cambiar los equipos, la categoría ni el grupo de un "
            "partido que ya empezó o tiene acta. Solo se pueden cambiar fecha, "
            "hora, cancha y fase."
        )

    nuevo = {**actual, **{c: data[c] for c in cambiados}}
    validar_inscripcion_equipos(
        get_equipo_or_404(nuevo["equipo_local_id"]),
        get_equipo_or_404(nuevo["equipo_visitante_id"]),
        nuevo["categoria"],
        nuevo["grupo"] if es_fase_de_grupos(data.get("fase", partido.fase)) else None,
    )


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
    """Borra un partido que todavía no tiene acta.

    Si ya tiene eventos (incluso eliminados) o tiempos muertos, no se borra:
    antes reventaba con 500 (la FK de eventos no admite NULL) y, de haber
    funcionado, se habría llevado el rastro de auditoría con él. Un partido
    jugado se corrige reabriendo el acta, no borrándolo.
    """
    partido = get_partido_or_404(partido_id)
    con_eventos = Evento.query.filter_by(partido_id=partido.id).count()
    con_tm = TiempoMuerto.query.filter_by(partido_id=partido.id).count()
    if con_eventos or con_tm:
        raise ConflictError(
            "No se puede eliminar un partido con acta registrada "
            f"({con_eventos} evento(s), {con_tm} tiempo(s) muerto(s)). "
            "Si hay que corregirlo, reabre el acta."
        )
    db.session.delete(partido)
    db.session.commit()


# --- Flujo de estado / cronómetro del acta -------------------------------

ACCION_INVALIDA = "No se puede completar esta acción en el estado actual del partido."


def zona_torneo():
    """Huso horario en el que están escritas las horas del fixture.

    `partido.fecha` y `partido.hora` son hora de cancha (Colombia), no UTC.
    Comparar eso contra un `datetime.now()` ingenuo funciona en la portátil del
    desarrollador y se rompe en el servidor: Render corre en UTC, así que la
    resta daba 300 minutos de diferencia y la ventana rechazaba TODOS los
    partidos. Se configura con TZ_TORNEO por si el torneo se juega en otro país.
    """
    nombre = os.environ.get("TZ_TORNEO", "America/Bogota").strip() or "America/Bogota"
    try:
        return ZoneInfo(nombre)
    except ZoneInfoNotFoundError as exc:
        # Mejor fallar con un mensaje claro que asumir UTC en silencio, que es
        # exactamente el error que esta función existe para evitar.
        raise ConfigError(
            f"TZ_TORNEO='{nombre}' no es un huso horario válido "
            "(ejemplo: America/Bogota)."
        ) from exc


def _validar_ventana_inicio(partido):
    """Bloquea iniciar un partido muy lejos de su hora programada.

    DESACTIVADA por defecto: en un torneo real las jornadas se atrasan más de
    una hora con frecuencia, y un bloqueo rígido impediría planillar un partido
    que sí se está jugando. Se activa poniendo VENTANA_INICIO_MINUTOS > 0.
    """
    minutos = int(os.environ.get("VENTANA_INICIO_MINUTOS", 0))
    if minutos <= 0:
        return

    # Ambos con huso explícito: así la resta da lo mismo corra donde corra.
    zona = zona_torneo()
    programado = datetime.combine(partido.fecha, partido.hora, tzinfo=zona)
    ahora = datetime.now(zona)
    diferencia = abs((ahora - programado).total_seconds()) / 60
    if diferencia > minutos:
        raise ConflictError(
            f"El partido está programado para el {partido.fecha} a las "
            f"{partido.hora.strftime('%H:%M')}. Solo puede iniciarse dentro de "
            f"±{minutos} minutos de esa hora."
        )


def iniciar_partido(partido_id):
    partido = get_partido_or_404(partido_id)
    if partido.estado != EstadoPartidoEnum.PROGRAMADO:
        raise ConflictError(
            "Solo se puede iniciar un partido en estado PROGRAMADO. "
            f"Este partido está {partido.estado.value}."
        )
    _validar_ventana_inicio(partido)
    partido.estado = EstadoPartidoEnum.EN_CURSO
    if not partido.inicio_t1:
        partido.inicio_t1 = _now()
    db.session.commit()
    return partido.to_dict()


def fin_primer_tiempo(partido_id):
    partido = get_partido_or_404(partido_id)
    if partido.estado != EstadoPartidoEnum.EN_CURSO:
        raise ConflictError("Solo se puede cerrar el 1er tiempo si el partido está en curso.")
    if partido.etapa() != "PRIMER_TIEMPO":
        raise ConflictError("El primer tiempo ya fue finalizado.")
    partido.fin_t1 = _now()
    # Congela el marcador exacto del primer tiempo.
    partido.goles_local_t1 = partido.goles_local
    partido.goles_visita_t1 = partido.goles_visitante
    db.session.commit()
    return partido.to_dict()


def iniciar_segundo_tiempo(partido_id):
    partido = get_partido_or_404(partido_id)
    if partido.estado != EstadoPartidoEnum.EN_CURSO:
        raise ConflictError("El partido no está en curso.")
    if not partido.fin_t1:
        raise ConflictError("Primero debes finalizar el primer tiempo.")
    if partido.inicio_t2:
        raise ConflictError("El segundo tiempo ya fue iniciado.")
    partido.inicio_t2 = _now()
    db.session.commit()
    return partido.to_dict()


def reabrir_partido(partido_id, motivo, quien="un administrador"):
    """Devuelve un partido FINALIZADO a EN_CURSO para corregir el acta.

    Solo ADMIN (el guard está en la ruta). Es la vía legítima para arreglar un
    cierre equivocado: sin esto, un gol mal asignado quedaba en el acta para
    siempre, porque los eventos solo se editan con el partido EN_CURSO.

    Deja constancia en las observaciones del acta: una corrección de resultado
    tiene que ser rastreable, no silenciosa.
    """
    partido = get_partido_or_404(partido_id)

    if partido.estado != EstadoPartidoEnum.FINALIZADO:
        raise ConflictError(
            "Solo se puede reabrir un partido FINALIZADO. "
            f"Este partido está {partido.estado.value}."
        )
    if not isinstance(motivo, str) or not motivo.strip():
        raise ValidationError(
            details={"motivo": "Indica por qué se reabre el acta (queda registrado)"}
        )

    partido.estado = EstadoPartidoEnum.EN_CURSO
    partido.fin_t2 = None
    # Si se había cerrado el 1er tiempo pero nunca se abrió el 2do, el partido
    # quedaría en DESCANSO y no dejaría registrar. Se ubica en el 2do tiempo.
    if partido.fin_t1 and not partido.inicio_t2:
        partido.inicio_t2 = _now()

    marca = (
        f"{MARCA_ACTA_REABIERTA} el {_now().strftime('%Y-%m-%d %H:%M')} UTC "
        f"por {quien}. Motivo: {motivo.strip()}]"
    )
    nuevas = f"{partido.observaciones}\n{marca}" if partido.observaciones else marca
    if len(nuevas) > MAX_OBSERVACIONES:
        sobra = len(nuevas) - MAX_OBSERVACIONES
        raise ValidationError(
            details={"motivo": f"El motivo es muy largo para el acta: quítale {sobra} caracteres."}
        )
    partido.observaciones = nuevas
    # Lo que se verificó ya no vale: el acta va a cambiar.
    _limpiar_verificacion(partido)

    db.session.commit()
    return partido.to_dict()


VERIFICACIONES = ("VERIFICADA", "CON_DIFERENCIAS")


def _limpiar_verificacion(partido):
    partido.verificacion = None
    partido.verificacion_nota = None
    partido.verificado_por = None
    partido.verificado_en = None


def verificar_partido(partido_id, estado, nota, usuario):
    """Estadísticas marca el acta como revisada contra la planilla física.

    VERIFICADA: coincide. CON_DIFERENCIAS: no coincide y la nota dice qué
    (queda a la vista mientras alguien la corrige). PENDIENTE la vuelve atrás.
    Solo actas cerradas: la de un partido en juego todavía puede cambiar.
    """
    partido = get_partido_or_404(partido_id)
    if partido.estado != EstadoPartidoEnum.FINALIZADO:
        raise ConflictError("Solo se verifican actas cerradas.")
    nota = nota.strip() if isinstance(nota, str) else ""
    if estado == "PENDIENTE":
        _limpiar_verificacion(partido)
    elif estado in VERIFICACIONES:
        if estado == "CON_DIFERENCIAS" and not nota:
            raise ValidationError(details={"nota": "Escribe qué no coincide con la planilla física."})
        if len(nota) > 500:
            raise ValidationError(details={"nota": "Máximo 500 caracteres."})
        partido.verificacion = estado
        partido.verificacion_nota = nota or None
        partido.verificado_por = (usuario or "")[:150] or None
        partido.verificado_en = _now()
    else:
        raise ValidationError(
            details={"estado": "Usa VERIFICADA, CON_DIFERENCIAS o PENDIENTE."}
        )
    db.session.commit()
    return partido.to_dict()


def listar_para_verificar(fecha=None):
    """Actas cerradas y las reabiertas que se están corrigiendo, en orden."""
    from app.utils.demo import solo_reales

    q = solo_reales(Partido.query, Partido).filter(
        Partido.estado.in_([EstadoPartidoEnum.FINALIZADO, EstadoPartidoEnum.EN_CURSO])
    )
    if fecha:
        q = q.filter(Partido.fecha == fecha)
    salida = []
    for p in q.order_by(Partido.fecha.asc(), Partido.hora.asc(), Partido.id.asc()).all():
        if p.estado == EstadoPartidoEnum.EN_CURSO and not p.acta_reabierta():
            continue  # en juego: es de la mesa
        d = p.to_dict(public=True)
        # Lo que necesita quien verifica, sin la mesa (usuarios de planilleros).
        d["goles_local"], d["goles_visitante"] = p.goles_local, p.goles_visitante
        d["verificacion"] = p.verificacion_dict()
        d["acta_reabierta"] = p.acta_reabierta()
        salida.append(d)
    return salida


MAX_OBSERVACIONES = 1000  # Partido.observaciones


def _observaciones_al_cerrar(partido, observaciones):
    """Texto de observaciones del acta al finalizar.

    Si el acta se había reabierto, la nota nueva va DEBAJO de lo que ya había:
    antes la reemplazaba y se perdía la constancia de quién la reabrió y por
    qué. Una nota vacía no borra nada. Se valida el largo antes de tocar el
    partido: un texto de más hacía fallar el cierre con «Error interno».
    """
    if observaciones is not None and not isinstance(observaciones, str):
        raise ValidationError(details={"observaciones": "Las observaciones deben ser texto."})
    nota = (observaciones or "").strip()
    actuales = partido.observaciones or ""
    if not nota:
        return partido.observaciones
    nuevas = f"{actuales}\n{nota}" if partido.acta_reabierta() and actuales else nota
    if len(nuevas) > MAX_OBSERVACIONES:
        disponibles = MAX_OBSERVACIONES - (len(nuevas) - len(nota))
        raise ValidationError(
            details={
                "observaciones": (
                    f"Las observaciones son muy largas: caben {max(disponibles, 0)} "
                    f"caracteres y escribiste {len(nota)}."
                )
            }
        )
    return nuevas


def _validar_mvp(partido, mvp_jugador_id):
    """El MVP es obligatorio y tiene que jugar en uno de los dos equipos."""
    from app.models import Jugador

    if mvp_jugador_id in (None, ""):
        raise ValidationError(
            details={"mvp_jugador_id": "Elige el MVP del partido antes de finalizar."}
        )
    try:
        jugador_id = int(mvp_jugador_id)
    except (TypeError, ValueError):
        jugador_id = None
    jugador = db.session.get(Jugador, jugador_id) if jugador_id else None
    if not jugador or jugador.equipo_id not in (
        partido.equipo_local_id,
        partido.equipo_visitante_id,
    ):
        raise ValidationError(
            details={"mvp_jugador_id": "El MVP tiene que ser un jugador de uno de los dos equipos."}
        )
    return jugador


MAX_GOLES_7M = 30


def _validar_7m(partido, lanzamientos_7m):
    """Serie de 7 m al cerrar el acta (reglamento, punto 9).

    Solo cuenta en un partido de eliminación (no de grupos) que terminó
    empatado: ahí es obligatoria y no puede quedar igualada. En cualquier otro
    caso se ignora lo que llegue y queda en nulo. Devuelve (local, visitante).
    """
    from app.utils.fases import es_fase_de_grupos

    if es_fase_de_grupos(partido.fase) or partido.goles_local != partido.goles_visitante:
        return None, None
    datos = lanzamientos_7m if isinstance(lanzamientos_7m, dict) else {}
    valores = []
    for lado in ("local", "visitante"):
        v = datos.get(lado)
        if isinstance(v, bool) or not isinstance(v, int) or not 0 <= v <= MAX_GOLES_7M:
            raise ValidationError(
                details={
                    "lanzamientos_7m": (
                        "El partido terminó empatado: anota cuántos lanzamientos "
                        "de 7 m convirtió cada equipo."
                    )
                }
            )
        valores.append(v)
    if valores[0] == valores[1]:
        raise ValidationError(
            details={
                "lanzamientos_7m": (
                    "Los lanzamientos de 7 m no pueden quedar empatados: siguen "
                    "uno por equipo hasta que haya ganador."
                )
            }
        )
    return valores[0], valores[1]


def finalizar_partido(
    partido_id, planillero_nombre, observaciones=None, mvp_jugador_id=None, lanzamientos_7m=None
):
    partido = get_partido_or_404(partido_id)
    if partido.estado != EstadoPartidoEnum.EN_CURSO:
        raise ConflictError(
            "No se puede finalizar: el partido no está en curso."
        )
    # La firma sale de la mesa asignada; el texto libre queda solo para las
    # actas sin mesa (partidos anteriores a la asignación de planilleros).
    firma = partido.firma_mesa()
    if not firma and partido.acta_reabierta() and partido.planillero_nombre:
        # Corrección de un acta sin mesa: firman los que la cerraron la
        # primera vez, no quien la corrige.
        firma = partido.planillero_nombre
    if not firma:
        if not isinstance(planillero_nombre, str) or not planillero_nombre.strip():
            raise ValidationError(
                details={
                    "planillero_nombre": (
                        "Este partido no tiene mesa asignada: escribe quién "
                        "diligenció el acta, o pídele al organizador que asigne "
                        "los 2 planilleros."
                    )
                }
            )
        firma = planillero_nombre.strip()
        if len(firma) > 150:
            raise ValidationError(
                details={"planillero_nombre": "Máximo 150 caracteres."}
            )
    if len(partido.arbitros) != 2:
        raise ConflictError(
            "Debes asignar los 2 árbitros del partido antes de finalizar."
        )
    mvp = _validar_mvp(partido, mvp_jugador_id)
    ahora = _now()
    if not partido.fin_t1:
        partido.fin_t1 = ahora
    if not partido.fin_t2:
        partido.fin_t2 = ahora
    nuevas = _observaciones_al_cerrar(partido, observaciones)
    # Red de seguridad: el marcador final sale de los goles registrados (por si
    # algo lo dejó desfasado), que es lo que leen las posiciones.
    from app.services.evento_service import _recalcular_marcador

    _recalcular_marcador(partido)
    goles_7m_local, goles_7m_visitante = _validar_7m(partido, lanzamientos_7m)
    partido.goles_7m_local = goles_7m_local
    partido.goles_7m_visitante = goles_7m_visitante
    partido.estado = EstadoPartidoEnum.FINALIZADO
    partido.planillero_nombre = firma
    partido.observaciones = nuevas
    partido.mvp_jugador_id = mvp.id
    db.session.commit()
    return partido.to_dict()


def get_acta(partido_id, incluir_eliminados=False):
    """Acta completa: partido + eventos + tiempos muertos.

    `incluir_eliminados` agrega los eventos borrados, marcados con
    `eliminado: true` y con quién y cuándo los quitó. Es el rastro de
    auditoría: sin esta opción, el borrado lógico guardaría la evidencia en un
    lugar al que nadie puede llegar sin abrir la base a mano, que es lo mismo
    que no guardarla. Queda restringido a ADMIN en la ruta.
    """
    partido = get_partido_or_404(partido_id)
    consulta = (
        Evento.query if incluir_eliminados else Evento.vigentes()
    ).filter_by(partido_id=partido_id)
    eventos = consulta.order_by(Evento.minuto.asc(), Evento.id.asc()).all()
    tiempos_muertos = (
        TiempoMuerto.query.filter_by(partido_id=partido_id)
        .order_by(TiempoMuerto.minuto.asc())
        .all()
    )
    return {
        "partido": partido.to_dict(public=False),
        # El acta es solo para staff (ver la ruta): acá sí va el rastro.
        "eventos": [e.to_dict(auditoria=True) for e in eventos],
        "tiempos_muertos": [tm.to_dict() for tm in tiempos_muertos],
    }


def _plantel(equipo_id):
    from app.models import Jugador

    return (
        Jugador.query.filter_by(equipo_id=equipo_id)
        .order_by(*Jugador.orden_por_camiseta())
        .all()
    )


def _equipo_bloque(equipo, plantel):
    """Datos de un equipo para el detalle: incluye color y plantel."""
    d = equipo.to_dict() if equipo else {"id": None, "nombre": "—", "logo_url": None, "color": "#0f1923"}
    d["plantel"] = [
        {
            "id": j.id,
            "nombre": j.nombre,
            "numero_camiseta": j.numero_camiseta,
            "foto_url": j.foto_url,
        }
        for j in plantel
    ]
    return d


def _fila_jugador_vacia(j):
    return {
        "jugador_id": j.id,
        "numero_camiseta": j.numero_camiseta,
        "nombre": j.nombre,
        "amonestaciones": 0,
        "exclusiones_2min": 0,
        "descalificaciones": 0,
        "goles": 0,
        "descalificado": False,
    }


def _stats_jugadores(eventos, plantel):
    """Fila por jugador del plantel (incluye ceros), ordenada goles desc, dorsal asc."""
    rows = {j.id: _fila_jugador_vacia(j) for j in plantel}
    for e in eventos:
        r = rows.get(e.jugador_id)
        if r is None:
            continue
        tipo = e.tipo.value
        if tipo == "GOL":
            r["goles"] += 1
        elif tipo == "TARJETA_AMARILLA":
            r["amonestaciones"] += 1
        elif tipo == "EXCLUSION_2MIN":
            r["exclusiones_2min"] += 1
        elif tipo == "TARJETA_ROJA":
            r["descalificaciones"] += 1
            r["descalificado"] = True
    return sorted(
        # Sin número («s/n») al final, sin comparar None con enteros.
        rows.values(),
        key=lambda x: (-x["goles"], x["numero_camiseta"] is None, x["numero_camiseta"] or 0),
    )


def _totales_equipo(eventos_equipo):
    def _c(tipo):
        return sum(1 for e in eventos_equipo if e.tipo.value == tipo)

    return {
        "amonestaciones": _c("TARJETA_AMARILLA"),
        "exclusiones_2min": _c("EXCLUSION_2MIN"),
        "descalificaciones": _c("TARJETA_ROJA"),
        "goles": _c("GOL"),
    }


def _mvp_detalle(partido, ev_local, ev_visit, plantel_local, plantel_visitante):
    """El MVP con su lado y sus números en este partido, para la tarjeta pública."""
    mvp = partido.mvp_dict()
    if not mvp:
        return None
    local = mvp["equipo_id"] == partido.equipo_local_id
    stats = _stats_jugadores(
        ev_local if local else ev_visit,
        plantel_local if local else plantel_visitante,
    )
    fila = next((r for r in stats if r["jugador_id"] == mvp["jugador_id"]), None)
    mvp["equipo_lado"] = "local" if local else "visitante"
    mvp["goles"] = fila["goles"] if fila else 0
    return mvp


def get_detalle(partido_id, public=False):
    """
    Detalle unificado del partido (estilo acta IHF adaptado).
    - FINALIZADO (o admin): todo (marcador, totales, score por tiempo,
      estadísticas por jugador, timeline, metadata).
    - PROGRAMADO/EN_CURSO para el público: contexto + plantel, sin números.
    """
    from app.models.evento import TipoEventoEnum  # noqa: F401

    partido = get_partido_or_404(partido_id)
    finalizado = partido.estado == EstadoPartidoEnum.FINALIZADO
    # El público ve el partido en vivo (marcador, totales, minuto a minuto)
    # desde que arranca; el admin, siempre. MVP y observaciones: al cerrar.
    en_curso = partido.estado == EstadoPartidoEnum.EN_CURSO
    full = finalizado or en_curso or not public
    cerrado = finalizado or not public

    local = partido.equipo_local
    visitante = partido.equipo_visitante
    plantel_local = _plantel(partido.equipo_local_id)
    plantel_visitante = _plantel(partido.equipo_visitante_id)

    contexto = {
        "categoria": partido.categoria.value,
        "fase": partido.fase,
        "estado": partido.estado.value,
    }
    encabezado = {
        "fecha": partido.fecha.isoformat() if partido.fecha else None,
        "hora": partido.hora.strftime("%H:%M") if partido.hora else None,
        "cancha": partido.cancha,
        "arbitros": [a.to_dict() for a in partido.arbitros],
    }
    equipos = {
        "local": _equipo_bloque(local, plantel_local),
        "visitante": _equipo_bloque(visitante, plantel_visitante),
    }

    base = {
        "disponible": full,
        "estado": partido.estado.value,
        "contexto": contexto,
        "encabezado": encabezado,
        "equipos": equipos,
        "partido": partido.to_dict(public=public),
    }

    if not full:
        # Sin marcador, totales, score, timeline ni metadata.
        base.update(
            {
                "marcador": {"visible": False, "final": None, "primer_tiempo": None},
                "totales": None,
                "score_por_tiempo": None,
                "estadisticas_jugadores": {
                    "local": [
                        {"jugador_id": j.id, "numero_camiseta": j.numero_camiseta, "nombre": j.nombre}
                        for j in plantel_local
                    ],
                    "visitante": [
                        {"jugador_id": j.id, "numero_camiseta": j.numero_camiseta, "nombre": j.nombre}
                        for j in plantel_visitante
                    ],
                },
                "timeline": [],
                "metadata": None,
                "mvp": None,
            }
        )
        return base

    eventos = (
        Evento.vigentes()
        .filter_by(partido_id=partido_id)
        .order_by(Evento.minuto.asc(), Evento.id.asc())
        .all()
    )
    # El 2do tiempo siempre después del 1ro: la mesa a veces lo anota desde el
    # minuto 1 y por minuto quedaba mezclado (sort estable: conserva el orden
    # por minuto dentro de cada mitad).
    eventos.sort(key=lambda e: e.tiempo == "SEGUNDO_TIEMPO")
    ev_local = [e for e in eventos if e.equipo_id == partido.equipo_local_id]
    ev_visit = [e for e in eventos if e.equipo_id == partido.equipo_visitante_id]

    def _goles_tiempo(evs, segundo):
        return sum(
            1
            for e in evs
            if e.tipo.value == "GOL"
            and ((e.tiempo == "SEGUNDO_TIEMPO") == segundo)
        )

    # 1T: marcador congelado en fin_primer_tiempo; si es nulo (histórico), se
    # calcula desde los eventos. 2T = final - 1T.
    if partido.goles_local_t1 is not None:
        t1_local = partido.goles_local_t1
        t1_visit = partido.goles_visita_t1 or 0
    else:
        t1_local = _goles_tiempo(ev_local, False)
        t1_visit = _goles_tiempo(ev_visit, False)
    t2_local = partido.goles_local - t1_local
    t2_visit = partido.goles_visitante - t1_visit

    nombres = {j.id: j.nombre for j in [*plantel_local, *plantel_visitante]}
    color_local = equipos["local"]["color"]
    color_visit = equipos["visitante"]["color"]

    timeline = [
        {
            "id": e.id,
            "minuto": e.minuto,
            "tiempo": e.tiempo,
            "tipo": e.tipo.value,
            "equipo_id": e.equipo_id,
            "equipo_lado": "local"
            if e.equipo_id == partido.equipo_local_id
            else "visitante",
            "jugador_id": e.jugador_id,
            "jugador_nombre": nombres.get(e.jugador_id) if e.jugador_id else None,
            "color": color_local
            if e.equipo_id == partido.equipo_local_id
            else color_visit,
        }
        for e in eventos
    ]

    base.update(
        {
            "marcador": {
                "visible": True,
                "final": {
                    "local": partido.goles_local,
                    "visitante": partido.goles_visitante,
                },
                "primer_tiempo": {"local": t1_local, "visitante": t1_visit},
            },
            "totales": {
                "local": _totales_equipo(ev_local),
                "visitante": _totales_equipo(ev_visit),
            },
            "score_por_tiempo": {
                "primer_tiempo": {"local": t1_local, "visitante": t1_visit},
                "segundo_tiempo": {"local": t2_local, "visitante": t2_visit},
            },
            "estadisticas_jugadores": {
                "local": _stats_jugadores(ev_local, plantel_local),
                "visitante": _stats_jugadores(ev_visit, plantel_visitante),
            },
            "timeline": timeline,
            "mvp": (
                _mvp_detalle(partido, ev_local, ev_visit, plantel_local, plantel_visitante)
                if cerrado
                else None
            ),
            "metadata": {
                "planillero_nombre": partido.planillero_nombre,
                "observaciones": partido.observaciones,
            }
            if cerrado
            else None,
        }
    )
    return base
