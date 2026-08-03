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


def goleadores(categoria=None, limit=10):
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
    # Solo partidos FINALIZADO; se agrupa el cálculo por categoría + grupo.
    query = Partido.query.filter(Partido.estado == EstadoPartidoEnum.FINALIZADO)
    if categoria:
        query = query.filter(Partido.categoria == categoria)
    if grupo:
        query = query.filter(Partido.grupo == grupo)
    partidos = query.all()

    tabla = {}

    def _asegurar(equipo):
        if equipo.id not in tabla:
            tabla[equipo.id] = _fila_vacia(equipo)
        return tabla[equipo.id]

    for p in partidos:
        local = _asegurar(p.equipo_local)
        visitante = _asegurar(p.equipo_visitante)
        gl, gv = p.goles_local, p.goles_visitante

        local["pj"] += 1
        visitante["pj"] += 1
        local["gf"] += gl
        local["gc"] += gv
        visitante["gf"] += gv
        visitante["gc"] += gl

        if gl > gv:
            local["pg"] += 1
            visitante["pp"] += 1
            local["pts"] += PUNTOS_VICTORIA
            visitante["pts"] += PUNTOS_DERROTA
        elif gl < gv:
            visitante["pg"] += 1
            local["pp"] += 1
            visitante["pts"] += PUNTOS_VICTORIA
            local["pts"] += PUNTOS_DERROTA
        else:
            local["pe"] += 1
            visitante["pe"] += 1
            local["pts"] += PUNTOS_EMPATE
            visitante["pts"] += PUNTOS_EMPATE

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
