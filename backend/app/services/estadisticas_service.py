from sqlalchemy import func

from app.extensions import db
from app.models import Equipo, Evento, Jugador, Partido
from app.models.evento import TipoEventoEnum
from app.models.partido import EstadoPartidoEnum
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
        # Regla del acta: las estadísticas solo consideran partidos FINALIZADOS.
        .filter(Partido.estado == EstadoPartidoEnum.FINALIZADO)
    )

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

    Solo se contabilizan partidos FINALIZADO; los puntos siguen siendo 2/1/0.
    """
    eq_query = Equipo.query
    if categoria:
        eq_query = eq_query.filter(Equipo.categoria == categoria)
    if grupo:
        eq_query = eq_query.filter(Equipo.grupo == grupo)

    # Toda fila arranca en cero: es el COALESCE del LEFT JOIN.
    tabla = {e.id: _fila_vacia(e) for e in eq_query.all()}

    query = Partido.query.filter(Partido.estado == EstadoPartidoEnum.FINALIZADO)
    if categoria:
        query = query.filter(Partido.categoria == categoria)
    if grupo:
        query = query.filter(Partido.grupo == grupo)

    for p in query.all():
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
        # Consistencia del acta: PJ debe igualar PG + PE + PP.
        assert fila["pj"] == fila["pg"] + fila["pe"] + fila["pp"], (
            f"Inconsistencia en posiciones: {fila['nombre_equipo']}"
        )

    # Orden: PTS desc, DG desc, GF desc, nombre asc (estable).
    return sorted(
        tabla.values(),
        key=lambda f: (-f["pts"], -f["dg"], -f["gf"], f["nombre_equipo"]),
    )
