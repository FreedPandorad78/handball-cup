from flask import Blueprint, request
from flask_jwt_extended import jwt_required

from app.schemas import evento_schema
from app.services import evento_service
from app.utils.errors import ValidationError
from app.utils.responses import success

eventos_bp = Blueprint("eventos", __name__)


@eventos_bp.get("/eventos")
def listar_eventos():
    raw = request.args.get("partido_id")
    if raw is None:
        raise ValidationError(details={"partido_id": "El filtro partido_id es obligatorio"})
    try:
        partido_id = int(raw)
    except ValueError:
        raise ValidationError(details={"partido_id": "Debe ser un entero"})
    return success(evento_service.list_eventos(partido_id))


@eventos_bp.post("/eventos")
@jwt_required()
def crear_evento():
    data = evento_schema.validate_create(request.get_json(silent=True))
    return success(evento_service.create_evento(data), status_code=201)


@eventos_bp.delete("/eventos/<int:evento_id>")
@jwt_required()
def eliminar_evento(evento_id):
    return success(evento_service.delete_evento(evento_id))
