from sqlalchemy import distinct

from app.extensions import db
from app.models import GaleriaFoto
from app.utils.errors import NotFoundError


def list_fotos(anio=None, categoria=None):
    query = GaleriaFoto.query
    if anio is not None:
        query = query.filter(GaleriaFoto.anio == anio)
    if categoria:
        query = query.filter(GaleriaFoto.categoria == categoria)
    fotos = query.order_by(
        GaleriaFoto.anio.desc(), GaleriaFoto.id.asc()
    ).all()
    return [f.to_dict() for f in fotos]


def list_anios():
    rows = (
        db.session.query(distinct(GaleriaFoto.anio))
        .order_by(GaleriaFoto.anio.desc())
        .all()
    )
    return [r[0] for r in rows]


def get_foto_or_404(foto_id):
    foto = db.session.get(GaleriaFoto, foto_id)
    if foto is None:
        raise NotFoundError(f"Foto {foto_id} no encontrada")
    return foto


def create_foto(data):
    foto = GaleriaFoto(
        anio=data["anio"],
        titulo=data["titulo"],
        image_url=data["image_url"],
        descripcion=data.get("descripcion"),
        categoria=data.get("categoria"),
    )
    db.session.add(foto)
    db.session.commit()
    return foto.to_dict()


def update_foto(foto_id, data):
    foto = get_foto_or_404(foto_id)
    for field, value in data.items():
        setattr(foto, field, value)
    db.session.commit()
    return foto.to_dict()


def delete_foto(foto_id):
    foto = get_foto_or_404(foto_id)
    db.session.delete(foto)
    db.session.commit()
