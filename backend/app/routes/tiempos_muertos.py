from flask import Blueprint, request
from flask_jwt_extended import jwt_required

from app.schemas import tiempo_muerto_schema
from app.services import partido_service, tiempo_muerto_service
from app.utils.auth import ROL_ADMIN, ROL_PLANILLERO, role_required
from app.utils.responses import success

tiempos_muertos_bp = Blueprint("tiempos_muertos", __name__)


@tiempos_muertos_bp.post("/tiempos-muertos")
@role_required(ROL_ADMIN, ROL_PLANILLERO)
def crear_tiempo_muerto():
    data = tiempo_muerto_schema.validate_create(request.get_json(silent=True))
    partido_service.get_partido_autorizado(data["partido_id"])
    return success(tiempo_muerto_service.create_tiempo_muerto(data), status_code=201)
