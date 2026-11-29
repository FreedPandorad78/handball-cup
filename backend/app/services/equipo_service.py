import unicodedata

from app.extensions import db
from app.models import Equipo, Partido
from app.utils.demo import solo_reales
from app.utils.errors import ConflictError, NotFoundError
from app.utils.fases import es_fase_de_grupos


def list_equipos(categoria=None, grupo=None, anio_edicion=None):
    query = solo_reales(Equipo.query, Equipo)
    if categoria:
        query = query.filter(Equipo.categoria == categoria)
    if grupo:
        query = query.filter(Equipo.grupo == grupo)
    if anio_edicion is not None:
        query = query.filter(Equipo.anio_edicion == anio_edicion)
    return [
        e.to_dict()
        for e in query.order_by(
            Equipo.categoria.asc(), Equipo.grupo.asc(), Equipo.nombre.asc()
        ).all()
    ]


def get_equipo_or_404(equipo_id):
    equipo = db.session.get(Equipo, equipo_id)
    if equipo is None:
        raise NotFoundError(f"Equipo {equipo_id} no encontrado")
    return equipo


def get_equipo(equipo_id):
    return get_equipo_or_404(equipo_id).to_dict()


def _normalizar(texto):
    sin_tildes = "".join(
        c for c in unicodedata.normalize("NFD", texto) if unicodedata.category(c) != "Mn"
    )
    return " ".join(sin_tildes.lower().split())


def _validar_nombre_libre(nombre, categoria, excluir_id=None):
    """Dos equipos con el mismo nombre en la misma categoría confunden fixture,
    planilla y tabla. Misma regla que al aprobar inscripciones: sin tildes ni
    mayúsculas, y solo contra equipos reales (los de la demo no cuentan)."""
    clave = _normalizar(nombre)
    otros = Equipo.query.filter(
        Equipo.categoria == categoria, Equipo.origen.is_(None)
    ).all()
    for otro in otros:
        if otro.id != excluir_id and _normalizar(otro.nombre) == clave:
            raise ConflictError(
                f"Ya hay un equipo llamado «{otro.nombre}» en esa categoría. "
                "Si es otro equipo, agrégale algo que lo distinga (por ejemplo «A» o «B»)."
            )


def _validar_cambio_de_categoria_o_grupo(equipo, data):
    """La categoría y el grupo de un equipo definen en qué tabla suman sus
    partidos. Cambiarlos con partidos ya armados rompía la tabla de posiciones:
    el equipo desaparecía de su categoría con sus resultados, o quedaba solo en
    un grupo nuevo mientras sus partidos seguían en el anterior."""
    partidos = (
        Partido.query.filter(
            db.or_(
                Partido.equipo_local_id == equipo.id,
                Partido.equipo_visitante_id == equipo.id,
            )
        ).all()
    )
    categoria = getattr(equipo.categoria, "value", equipo.categoria)
    if "categoria" in data and data["categoria"] != categoria and partidos:
        raise ConflictError(
            f"«{equipo.nombre}» ya tiene {len(partidos)} partido(s) en su categoría, "
            "así que no se le puede cambiar. Si se inscribió en la categoría "
            "equivocada, borra primero sus partidos (o el fixture de la categoría)."
        )
    if "grupo" in data and data["grupo"] != equipo.grupo:
        de_grupos = [p for p in partidos if es_fase_de_grupos(p.fase)]
        if de_grupos:
            raise ConflictError(
                f"«{equipo.nombre}» ya tiene {len(de_grupos)} partido(s) de la fase de "
                "grupos, así que no se le puede cambiar el grupo. Para rehacer los "
                "grupos, borra el fixture de la categoría en Fixture."
            )


def create_equipo(data):
    _validar_nombre_libre(data["nombre"], data["categoria"])
    equipo = Equipo(
        nombre=data["nombre"],
        categoria=data["categoria"],
        logo_url=data.get("logo_url"),
        grupo=data.get("grupo", "A"),
        anio_edicion=data.get("anio_edicion"),
    )
    db.session.add(equipo)
    db.session.commit()
    return equipo.to_dict()


def update_equipo(equipo_id, data):
    equipo = get_equipo_or_404(equipo_id)
    _validar_cambio_de_categoria_o_grupo(equipo, data)
    if "nombre" in data or "categoria" in data:
        _validar_nombre_libre(
            data.get("nombre", equipo.nombre),
            data.get("categoria", getattr(equipo.categoria, "value", equipo.categoria)),
            excluir_id=equipo.id,
        )
    for field, value in data.items():
        setattr(equipo, field, value)
    db.session.commit()
    return equipo.to_dict()


def delete_equipo(equipo_id):
    equipo = get_equipo_or_404(equipo_id)
    if equipo.jugadores.count() > 0:
        raise ConflictError(
            "No se puede eliminar un equipo con jugadores asociados"
        )
    if equipo.partidos_local.count() > 0 or equipo.partidos_visitante.count() > 0:
        raise ConflictError(
            "No se puede eliminar un equipo con partidos asociados"
        )
    db.session.delete(equipo)
    db.session.commit()
