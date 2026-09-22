from app.extensions import db
from app.models import PartidoPlanillero, Planillero, RolMesaEnum
from app.models.partido import EstadoPartidoEnum
from app.services.partido_service import get_partido_or_404
from app.utils.constants import MIN_PASSWORD_PLANILLERO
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
        if len(data["password"]) < MIN_PASSWORD_PLANILLERO:
            raise ValidationError(
                details={
                    "password": (
                        "La contraseña debe tener al menos "
                        f"{MIN_PASSWORD_PLANILLERO} caracteres"
                    )
                }
            )
        p.set_password(data["password"])
    db.session.commit()
    return p.to_dict()


def delete_planillero(planillero_id):
    p = get_planillero_or_404(planillero_id)
    asignaciones = PartidoPlanillero.query.filter_by(planillero_id=p.id).count()
    if asignaciones:
        raise ConflictError(
            f"«{p.nombre}» está asignado a {asignaciones} partido(s). "
            "Desactivalo en vez de borrarlo para no perder la firma de esas actas."
        )
    db.session.delete(p)
    db.session.commit()


# --- Mesa de control: los 2 planilleros de un partido --------------------

ROLES_MESA = [r.value for r in RolMesaEnum]


def asignar_planilleros(partido_id, asignaciones):
    """Define la mesa de un partido: exactamente 1 anotador y 1 cronometrista.

    Espeja `arbitro_service.asignar_arbitros` (2 árbitros por partido). Es
    idempotente: reemplaza la mesa completa, así que reasignar no acumula.
    """
    partido = get_partido_or_404(partido_id)

    if partido.estado == EstadoPartidoEnum.FINALIZADO:
        raise ConflictError(
            "El acta ya está cerrada: no se puede cambiar la mesa. "
            "Reabrí el acta si necesitás corregirla."
        )

    if not isinstance(asignaciones, list) or len(asignaciones) != 2:
        raise ValidationError(
            details={
                "planilleros": "Debés asignar exactamente 2 planilleros "
                "(un anotador y un cronometrista)"
            }
        )

    vistos_planillero, vistos_rol, filas = set(), set(), []
    for i, item in enumerate(asignaciones):
        if not isinstance(item, dict):
            raise ValidationError(
                details={"planilleros": "Cada asignación debe ser {planillero_id, rol}"}
            )

        pid, rol = item.get("planillero_id"), item.get("rol")

        if rol not in ROLES_MESA:
            raise ValidationError(
                details={f"planilleros.{i}.rol": f"Rol inválido. Permitidos: {ROLES_MESA}"}
            )
        if rol in vistos_rol:
            raise ValidationError(
                details={"planilleros": "No puede haber dos personas en el mismo puesto"}
            )

        planillero = get_planillero_or_404(pid)
        if not planillero.activo:
            raise ValidationError(
                details={
                    f"planilleros.{i}.planillero_id": (
                        f"«{planillero.nombre}» está inactivo"
                    )
                }
            )
        if planillero.id in vistos_planillero:
            raise ValidationError(
                details={"planilleros": "Los dos planilleros deben ser distintos"}
            )

        vistos_rol.add(rol)
        vistos_planillero.add(planillero.id)
        filas.append(PartidoPlanillero(planillero_id=planillero.id, rol=rol))

    # La mesa anterior se borra y se descarga a la base ANTES de insertar la
    # nueva: en un solo flush SQLAlchemy inserta antes de borrar y choca con la
    # única (partido_id, rol) cuando se reasigna el mismo puesto a otra persona.
    partido.planilleros_asignados.clear()
    db.session.flush()
    partido.planilleros_asignados = filas
    db.session.commit()
    return partido.to_dict()
