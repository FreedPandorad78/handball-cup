from flask import Blueprint, request
from flask_jwt_extended import jwt_required

from app.services import arbitro_service, partido_service
from app.utils.errors import ValidationError
from app.utils.auth import ROL_ADMIN, ROL_PLANILLERO, role_required
from app.utils.responses import success

arbitros_bp = Blueprint("arbitros", __name__)


@arbitros_bp.get("/arbitros")
def listar_arbitros():
    return success(arbitro_service.list_arbitros())


@arbitros_bp.post("/partidos/<int:partido_id>/arbitros")
@role_required(ROL_ADMIN, ROL_PLANILLERO)
def asignar_arbitros(partido_id):
    partido_service.get_partido_autorizado(partido_id)
    data = request.get_json(silent=True) or {}
    arbitro_ids = data.get("arbitro_ids")
    if not isinstance(arbitro_ids, list):
        raise ValidationError(
            details={"arbitro_ids": "Se espera una lista de 2 IDs de árbitro"}
        )
    return success(arbitro_service.asignar_arbitros(partido_id, arbitro_ids))
