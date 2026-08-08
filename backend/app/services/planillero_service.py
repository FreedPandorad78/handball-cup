from app.extensions import db
from app.models import Planillero
from app.utils.errors import ConflictError, NotFoundError, ValidationError


def list_planilleros():
    return [
        p.to_dict()
        for p in Planillero.query.order_by(Planillero.nombre.asc()).all()
    ]


def get_planillero_or_404(planillero_id):
    p = db.session.get(Planillero, planillero_id)
    if p is None:
        raise NotFoundError(f"Planillero {planillero_id} no encontrado")
    return p


def create_planillero(data):
    if Planillero.query.filter_by(username=data["username"]).first():
        raise ConflictError("Ya existe un planillero con ese usuario")
    p = Planillero(
        nombre=data["nombre"],
        username=data["username"],
        activo=data.get("activo", True),
    )
    p.set_password(data["password"])
    db.session.add(p)
    db.session.commit()
    return p.to_dict()


def update_planillero(planillero_id, data):
    p = get_planillero_or_404(planillero_id)
    if "nombre" in data:
        p.nombre = data["nombre"]
    if "activo" in data:
        p.activo = data["activo"]
    if "username" in data:
        existente = Planillero.query.filter_by(username=data["username"]).first()
        if existente and existente.id != p.id:
            raise ConflictError("Ya existe un planillero con ese usuario")
        p.username = data["username"]
    if data.get("password"):
        if len(data["password"]) < 4:
            raise ValidationError(
                details={"password": "La contraseña debe tener al menos 4 caracteres"}
            )
        p.set_password(data["password"])
    db.session.commit()
    return p.to_dict()


def delete_planillero(planillero_id):
    p = get_planillero_or_404(planillero_id)
    db.session.delete(p)
    db.session.commit()
