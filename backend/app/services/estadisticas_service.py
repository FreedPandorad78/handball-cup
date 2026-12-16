from flask import current_app
from sqlalchemy import func

from app.extensions import db
from app.models import Equipo, Evento, Jugador, Partido
from app.models.evento import TipoEventoEnum
from app.models.partido import EstadoPartidoEnum
from app.utils.demo import solo_reales
from app.utils.fases import es_fase_de_grupos
from app.utils.constants import (
    PUNTOS_DERROTA,
    PUNTOS_EMPATE,
    PUNTOS_VICTORIA,
)


def goleadores(categoria=None, limit=10, grupo=None):
    query = (
        db.session.query(
            Jugador.id.label("jugador_id"),
            Jugador.nombre.label("nombre_jugador"),
            Jugador.foto_url.label("foto_url"),
            Equipo.id.label("equipo_id"),
            Equipo.nombre.label("nombre_equipo"),
            Equipo.categoria.label("categoria"),
            Equipo.grupo.label("grupo"),
            func.count(Evento.id).label("goles"),
        )
        .join(Evento, Evento.jugador_id == Jugador.id)
        .join(Equipo, Jugador.equipo_id == Equipo.id)
        .join(Partido, Evento.partido_id == Partido.id)
        .filter(Evento.tipo == TipoEventoEnum.GOL)
        # Un gol eliminado del acta no le cuenta al goleador.
        .filter(Evento.eliminado_en.is_(None))
        # Regla del acta: las estadísticas solo consideran partidos FINALIZADOS.
        .filter(Partido.estado == EstadoPartidoEnum.FINALIZADO)
    )
    # Los goles de los partidos de la demo no cuentan para la tabla real.
    query = solo_reales(query, Partido)

    if categoria:
        query = query.filter(Equipo.categoria == categoria)
    if grupo:
        query = query.filter(Equipo.grupo == grupo)

    query = (
        query.group_by(Jugador.id, Equipo.id)
        .order_by(func.count(Evento.id).desc(), Jugador.nombre.asc())
    )

    if limit:
        query = query.limit(limit)

    return [
        {
            "jugador_id": row.jugador_id,
            "nombre_jugador": row.nombre_jugador,
            "equipo_id": row.equipo_id,
            "nombre_equipo": row.nombre_equipo,
            "foto_url": row.foto_url,
            "categoria": row.categoria.value,
            "grupo": row.grupo,
            "goles": row.goles,
        }
        for row in query.all()
    ]


def _fila_vacia(equipo):
    return {
        "equipo_id": equipo.id,
        "nombre_equipo": equipo.nombre,
        "categoria": equipo.categoria.value,
        "grupo": equipo.grupo,
        "pj": 0,
        "pg": 0,
        "pe": 0,
        "pp": 0,
        "gf": 0,
        "gc": 0,
        "dg": 0,
        "pts": 0,
    }


def posiciones(categoria=None, grupo=None):
    """Tabla de posiciones de los equipos INSCRITOS en la categoría/grupo.

    La base son los equipos, no los partidos: un equipo inscrito que todavía no
    jugó aparece igual, con todo en cero (equivale al LEFT JOIN + COALESCE
    contra los partidos finalizados). Antes se partía de los partidos, así que
    los equipos sin jugar quedaban fuera de la tabla.

    Solo se contabilizan partidos FINALIZADO de la fase de grupos (cuartos,
    semis y final no suman); los puntos siguen siendo 2/1/0.
    """
    eq_query = solo_reales(Equipo.query, Equipo)
    if categoria:
        eq_query = eq_query.filter(Equipo.categoria == categoria)
    if grupo:
        eq_query = eq_query.filter(Equipo.grupo == grupo)

    # Toda fila arranca en cero: es el COALESCE del LEFT JOIN.
    tabla = {e.id: _fila_vacia(e) for e in eq_query.all()}

    query = solo_reales(Partido.query, Partido).filter(
        Partido.estado == EstadoPartidoEnum.FINALIZADO
    )
    if categoria:
        query = query.filter(Partido.categoria == categoria)
    if grupo:
        query = query.filter(Partido.grupo == grupo)

    resultados = []  # (local, visitante, goles local, goles visitante): para el enfrentamiento directo
    for p in query.all():
        if not es_fase_de_grupos(p.fase):
            continue
        resultados.append((p.equipo_local_id, p.equipo_visitante_id, p.goles_local, p.goles_visitante))
        local = tabla.get(p.equipo_local_id)
        visitante = tabla.get(p.equipo_visitante_id)
        # Un equipo podría no estar en la tabla si su inscripción quedó en otra
        # categoría/grupo que el partido; cada lado se acumula por separado.
        if local is None and visitante is None:
            continue

        gl, gv = p.goles_local, p.goles_visitante

        for fila, propios, ajenos in (
            (local, gl, gv),
            (visitante, gv, gl),
        ):
            if fila is None:
                continue
            fila["pj"] += 1
            fila["gf"] += propios
            fila["gc"] += ajenos
            if propios > ajenos:
                fila["pg"] += 1
                fila["pts"] += PUNTOS_VICTORIA
            elif propios < ajenos:
                fila["pp"] += 1
                fila["pts"] += PUNTOS_DERROTA
            else:
                fila["pe"] += 1
                fila["pts"] += PUNTOS_EMPATE

    for fila in tabla.values():
        fila["dg"] = fila["gf"] - fila["gc"]
        # Consistencia del acta: PJ debe igualar PG + PE + PP. Antes era un
        # assert: una sola fila inconsistente devolvía 500 y dejaba a todo el
        # mundo sin tabla de posiciones (y con `python -O` la comprobación
        # desaparecía en silencio). Se registra y se sigue sirviendo el resto.
        if fila["pj"] != fila["pg"] + fila["pe"] + fila["pp"]:
            current_app.logger.error(
                "Posiciones inconsistentes en «%s» (equipo_id=%s): "
                "pj=%s pero pg+pe+pp=%s",
                fila["nombre_equipo"],
                fila["equipo_id"],
                fila["pj"],
                fila["pg"] + fila["pe"] + fila["pp"],
            )

    return ordenar_posiciones(list(tabla.values()), resultados)


def _puntos(propios, ajenos):
    if propios > ajenos:
        return PUNTOS_VICTORIA
    return PUNTOS_DERROTA if propios < ajenos else PUNTOS_EMPATE


def ordenar_posiciones(filas, resultados):
    """Criterio de desempate de balonmano (como EHF y las federaciones):

    1. Puntos.
    Entre los equipos empatados a puntos (en su categoría y grupo):
    2. Puntos en los partidos entre ellos.
    3. Diferencia de goles en esos partidos.
    4. Goles a favor en esos partidos.
    Y si siguen iguales:
    5. Diferencia de goles general.
    6. Goles a favor general.
    7. Nombre (el reglamento dice sorteo; el sistema necesita un orden fijo).
    """
    empates = {}
    for f in filas:
        empates.setdefault((f["categoria"], f["grupo"], f["pts"]), []).append(f["equipo_id"])

    directo = {}
    for ids in empates.values():
        if len(ids) < 2:
            continue
        entre = set(ids)
        mini = {i: [0, 0, 0] for i in entre}  # puntos, goles a favor, goles en contra
        for local, visitante, gl, gv in resultados:
            if local in entre and visitante in entre and gl is not None and gv is not None:
                mini[local][0] += _puntos(gl, gv)
                mini[visitante][0] += _puntos(gv, gl)
                mini[local][1] += gl
                mini[local][2] += gv
                mini[visitante][1] += gv
                mini[visitante][2] += gl
        for i, (pts, gf, gc) in mini.items():
            directo[i] = (-pts, -(gf - gc), -gf)

    return sorted(
        filas,
        key=lambda f: (
            -f["pts"],
            *directo.get(f["equipo_id"], (0, 0, 0)),
            -f["dg"],
            -f["gf"],
            f["nombre_equipo"],
        ),
    )


def resumen():
    """Cifras de cabecera del torneo, agregadas en la base.

    La portada mostraba cuatro números (equipos, partidos jugados, goles y el
    rango de fechas) y para eso se bajaba el fixture completo: 89 KB de
    partidos finalizados de los que solo usaba `.length` y las fechas. Esto
    devuelve lo mismo en menos de 1 KB.
    """
    finalizados = solo_reales(Partido.query, Partido).filter(
        Partido.estado == EstadoPartidoEnum.FINALIZADO
    )

    goles = finalizados.with_entities(
        func.coalesce(
            func.sum(Partido.goles_local + Partido.goles_visitante), 0
        )
    ).scalar()

    rango = solo_reales(
        db.session.query(func.min(Partido.fecha), func.max(Partido.fecha)), Partido
    ).one()
    # El torneo termina con lo último que haya en la agenda (la premiación),
    # no con el último partido cargado: las semis y finales se cargan cuando
    # termina la fase de grupos y, mientras tanto, el inicio decía que el
    # torneo acababa un día antes.
    from app.models import ActividadAgenda

    ultima_actividad = (
        db.session.query(func.max(ActividadAgenda.fecha))
        .filter(ActividadAgenda.visible.is_(True))
        .scalar()
    )
    fin = rango[1]
    if fin and ultima_actividad and ultima_actividad > fin:
        fin = ultima_actividad
    rango = (rango[0], fin)

    categorias = [
        c[0].value
        for c in solo_reales(db.session.query(Equipo.categoria), Equipo)
        .distinct()
        .all()
    ]

    return {
        "equipos": solo_reales(
            db.session.query(func.count(Equipo.id)), Equipo
        ).scalar(),
        "jugadores": solo_reales(
            db.session.query(func.count(Jugador.id)), Jugador
        ).scalar(),
        "partidos_jugados": finalizados.count(),
        "goles": int(goles or 0),
        "categorias": categorias,
        "fecha_inicio": rango[0].isoformat() if rango[0] else None,
        "fecha_fin": rango[1].isoformat() if rango[1] else None,
    }
