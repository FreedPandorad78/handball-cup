from app.extensions import db
from app.models import Arbitro
from app.services.partido_service import get_partido_or_404
from app.utils.errors import NotFoundError, ValidationError

# Nómina oficial de árbitros del torneo (semilla).
ARBITROS_SEED = [
    "Carlos Restrepo",
    "María Gómez",
    "Andrés Villa",
    "Laura Muñoz",
    "Jorge Cardona",
    "Diana Patiño",
    "Sebastián Ríos",
    "Paula Henao",
]


def list_arbitros():
    return [a.to_dict() for a in Arbitro.query.order_by(Arbitro.nombre.asc()).all()]


def seed_arbitros():
    """Crea los 8 árbitros oficiales si aún no existen (idempotente)."""
    creados = 0
    for nombre in ARBITROS_SEED:
        if not Arbitro.query.filter_by(nombre=nombre).first():
            db.session.add(Arbitro(nombre=nombre))
            creados += 1
    db.session.commit()
    return creados


def asignar_arbitros(partido_id, arbitro_ids):
    partido = get_partido_or_404(partido_id)

    if not isinstance(arbitro_ids, list) or len(arbitro_ids) != 2:
        raise ValidationError(
            details={"arbitro_ids": "Debes seleccionar exactamente 2 árbitros"}
        )
    if arbitro_ids[0] == arbitro_ids[1]:
        raise ValidationError(
            details={"arbitro_ids": "Los dos árbitros deben ser distintos"}
        )

    arbitros = []
    for aid in arbitro_ids:
        arbitro = db.session.get(Arbitro, aid)
        if arbitro is None:
            raise NotFoundError(f"Árbitro {aid} no encontrado")
        arbitros.append(arbitro)

    partido.arbitros = arbitros
    db.session.commit()
    return partido.to_dict()
