from app.extensions import db
from app.models import Transmision
from app.utils.errors import NotFoundError


def list_transmisiones():
    """Las que están en vivo primero; después, de la más nueva a la más vieja."""
    transmisiones = Transmision.query.order_by(
        Transmision.en_vivo.desc(), Transmision.id.desc()
    ).all()
    return [t.to_dict() for t in transmisiones]


def get_transmision_or_404(transmision_id):
    transmision = db.session.get(Transmision, transmision_id)
    if transmision is None:
        raise NotFoundError(f"Transmisión {transmision_id} no encontrada")
    return transmision


def create_transmision(data):
    transmision = Transmision(
        titulo=data["titulo"],
        youtube_id=data["youtube_id"],
        en_vivo=data.get("en_vivo", False),
    )
    db.session.add(transmision)
    db.session.commit()
    return transmision.to_dict()


def update_transmision(transmision_id, data):
    transmision = get_transmision_or_404(transmision_id)
    for field, value in data.items():
        setattr(transmision, field, value)
    db.session.commit()
    return transmision.to_dict()


def delete_transmision(transmision_id):
    transmision = get_transmision_or_404(transmision_id)
    db.session.delete(transmision)
    db.session.commit()
