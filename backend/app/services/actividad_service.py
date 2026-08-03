from app.extensions import db
from app.models import ActividadAgenda
from app.utils.errors import NotFoundError


def list_actividades(fecha=None, solo_visibles=True):
    query = ActividadAgenda.query
    if solo_visibles:
        query = query.filter(ActividadAgenda.visible.is_(True))
    if fecha is not None:
        query = query.filter(ActividadAgenda.fecha == fecha)
    actividades = query.order_by(
        ActividadAgenda.fecha.asc(), ActividadAgenda.hora_inicio.asc()
    ).all()
    return [a.to_dict() for a in actividades]


def get_actividad_or_404(actividad_id):
    actividad = db.session.get(ActividadAgenda, actividad_id)
    if actividad is None:
        raise NotFoundError(f"Actividad {actividad_id} no encontrada")
    return actividad


def create_actividad(data):
    actividad = ActividadAgenda(
        titulo=data["titulo"],
        fecha=data["fecha"],
        hora_inicio=data["hora_inicio"],
        hora_fin=data.get("hora_fin"),
        tipo=data["tipo"],
        descripcion=data.get("descripcion"),
        ubicacion=data.get("ubicacion"),
        visible=data.get("visible", True),
    )
    db.session.add(actividad)
    db.session.commit()
    return actividad.to_dict()


def update_actividad(actividad_id, data):
    actividad = get_actividad_or_404(actividad_id)
    for field, value in data.items():
        setattr(actividad, field, value)
    db.session.commit()
    return actividad.to_dict()


def delete_actividad(actividad_id):
    actividad = get_actividad_or_404(actividad_id)
    db.session.delete(actividad)
    db.session.commit()
