from flask import Blueprint, request

from app.schemas import transmision_schema
from app.services import transmision_service
from app.utils.auth import ROL_ADMIN, role_required
from app.utils.responses import success

transmisiones_bp = Blueprint("transmisiones", __name__)


@transmisiones_bp.get("/transmisiones")
def listar_transmisiones():
    return success(transmision_service.list_transmisiones())


@transmisiones_bp.post("/transmisiones")
@role_required(ROL_ADMIN)
def crear_transmision():
    data = transmision_schema.validate_create(request.get_json(silent=True))
    return success(transmision_service.create_transmision(data), status_code=201)


@transmisiones_bp.put("/transmisiones/<int:transmision_id>")
@role_required(ROL_ADMIN)
def actualizar_transmision(transmision_id):
    data = transmision_schema.validate_update(request.get_json(silent=True))
    return success(transmision_service.update_transmision(transmision_id, data))


@transmisiones_bp.delete("/transmisiones/<int:transmision_id>")
@role_required(ROL_ADMIN)
def eliminar_transmision(transmision_id):
    transmision_service.delete_transmision(transmision_id)
    return success({"deleted": transmision_id})
