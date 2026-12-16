from flask import Blueprint, request
from flask_jwt_extended import jwt_required

from app.services import arbitro_service, partido_service
from app.utils.errors import ValidationError
from app.utils.auth import ROLES_CORRECCION, ROLES_GESTION, role_required
from app.utils.responses import success

arbitros_bp = Blueprint("arbitros", __name__)


@arbitros_bp.get("/arbitros")
def listar_arbitros():
    return success(arbitro_service.list_arbitros())


@arbitros_bp.post("/partidos/<int:partido_id>/arbitros")
@role_required(*ROLES_CORRECCION)
def asignar_arbitros(partido_id):
    partido_service.get_partido_autorizado(partido_id)
    data = request.get_json(silent=True) or {}
    # La planilla los escribe a mano (`nombres`); el panel puede mandar ids.
    if "nombres" in data:
        return success(arbitro_service.asignar_arbitros_por_nombre(partido_id, data["nombres"]))
    arbitro_ids = data.get("arbitro_ids")
    if not isinstance(arbitro_ids, list):
        raise ValidationError(
            details={"arbitro_ids": "Se espera una lista de 2 IDs de árbitro"}
        )
    return success(arbitro_service.asignar_arbitros(partido_id, arbitro_ids))


# --- Editar la lista desde el panel (organizador y admin) ---------------------


@arbitros_bp.post("/arbitros")
@role_required(*ROLES_GESTION)
def crear_arbitro():
    return success(arbitro_service.crear_arbitro(request.get_json(silent=True)), status_code=201)


@arbitros_bp.put("/arbitros/<int:arbitro_id>")
@role_required(*ROLES_GESTION)
def actualizar_arbitro(arbitro_id):
    """`{nombre?, activo?}`: renombrar o activar/desactivar."""
    return success(arbitro_service.actualizar_arbitro(arbitro_id, request.get_json(silent=True)))


@arbitros_bp.delete("/arbitros/<int:arbitro_id>")
@role_required(*ROLES_GESTION)
def borrar_arbitro(arbitro_id):
    """Solo si no está en ninguna acta; si no, se desactiva."""
    arbitro_service.borrar_arbitro(arbitro_id)
    return success({"deleted": arbitro_id})

