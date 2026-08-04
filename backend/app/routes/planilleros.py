from flask import Blueprint, request

from app.schemas import planillero_schema
from app.services import planillero_service
from app.utils.auth import ROL_ADMIN, role_required
from app.utils.responses import success

planilleros_bp = Blueprint("planilleros", __name__)


@planilleros_bp.get("/planilleros")
@role_required(ROL_ADMIN)
def listar():
    return success(planillero_service.list_planilleros())


@planilleros_bp.post("/planilleros")
@role_required(ROL_ADMIN)
def crear():
    data = planillero_schema.validate_create(request.get_json(silent=True))
    return success(planillero_service.create_planillero(data), status_code=201)


@planilleros_bp.put("/planilleros/<int:planillero_id>")
@role_required(ROL_ADMIN)
def actualizar(planillero_id):
    data = planillero_schema.validate_update(request.get_json(silent=True))
    return success(planillero_service.update_planillero(planillero_id, data))


@planilleros_bp.delete("/planilleros/<int:planillero_id>")
@role_required(ROL_ADMIN)
def eliminar(planillero_id):
    planillero_service.delete_planillero(planillero_id)
    return success({"deleted": planillero_id})
