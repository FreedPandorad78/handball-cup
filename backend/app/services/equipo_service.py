from app.extensions import db
from app.models import Equipo
from app.utils.demo import solo_reales
from app.utils.errors import ConflictError, NotFoundError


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


def create_equipo(data):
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
