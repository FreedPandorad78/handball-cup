from sqlalchemy import func

from app.extensions import db
from app.models import Equipo, Evento, Jugador, Partido
from app.models.evento import TipoEventoEnum
from app.models.partido import EstadoPartidoEnum
from app.utils.constants import PUNTOS_EMPATE, PUNTOS_VICTORIA


def goleadores(categoria=None, limit=10):
    query = (
        db.session.query(
            Jugador.id.label("jugador_id"),
            Jugador.nombre.label("nombre_jugador"),
            Jugador.foto_url.label("foto_url"),
            Equipo.id.label("equipo_id"),
            Equipo.nombre.label("nombre_equipo"),
            Equipo.categoria.label("categoria"),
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
            "goles": row.goles,
        }
        for row in query.all()
    ]


def _fila_vacia(equipo):
    return {
        "equipo_id": equipo.id,
        "nombre_equipo": equipo.nombre,
        "categoria": equipo.categoria.value,
        "PJ": 0,
        "PG": 0,
        "PE": 0,
        "PP": 0,
        "GF": 0,
        "GC": 0,
        "DG": 0,
        "PTS": 0,
    }


def posiciones(categoria=None, grupo=None):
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

        local["PJ"] += 1
        visitante["PJ"] += 1
        local["GF"] += gl
        local["GC"] += gv
        visitante["GF"] += gv
        visitante["GC"] += gl

        if gl > gv:
            local["PG"] += 1
            visitante["PP"] += 1
            local["PTS"] += PUNTOS_VICTORIA
        elif gl < gv:
            visitante["PG"] += 1
            local["PP"] += 1
            visitante["PTS"] += PUNTOS_VICTORIA
        else:
            local["PE"] += 1
            visitante["PE"] += 1
            local["PTS"] += PUNTOS_EMPATE
            visitante["PTS"] += PUNTOS_EMPATE

    for fila in tabla.values():
        fila["DG"] = fila["GF"] - fila["GC"]

    return sorted(
        tabla.values(),
        key=lambda f: (f["PTS"], f["DG"], f["GF"]),
        reverse=True,
    )
