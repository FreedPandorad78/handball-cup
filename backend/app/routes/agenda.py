from flask import Blueprint, request
from flask_jwt_extended import jwt_required

from app.schemas import actividad_schema
from app.schemas.actividad_schema import parse_filtro_fecha
from app.services import actividad_service
from app.utils.auth import ROL_ADMIN, current_role, role_required
from app.utils.responses import success

agenda_bp = Blueprint("agenda", __name__)


@agenda_bp.get("/agenda/actividades")
@jwt_required(optional=True)
def listar_actividades():
    fecha_raw = request.args.get("fecha")
    fecha = parse_filtro_fecha(fecha_raw) if fecha_raw else None
    # El público (y el planillero) solo ve actividades visibles; el admin ve todas.
    es_admin = current_role() == ROL_ADMIN
    return success(
        actividad_service.list_actividades(fecha=fecha, solo_visibles=not es_admin)
    )


@agenda_bp.post("/agenda/actividades")
@role_required(ROL_ADMIN)
def crear_actividad():
    data = actividad_schema.validate_create(request.get_json(silent=True))
    return success(actividad_service.create_actividad(data), status_code=201)


@agenda_bp.put("/agenda/actividades/<int:actividad_id>")
@role_required(ROL_ADMIN)
def actualizar_actividad(actividad_id):
    data = actividad_schema.validate_update(request.get_json(silent=True))
    return success(actividad_service.update_actividad(actividad_id, data))


@agenda_bp.delete("/agenda/actividades/<int:actividad_id>")
@role_required(ROL_ADMIN)
def eliminar_actividad(actividad_id):
    actividad_service.delete_actividad(actividad_id)
    return success({"deleted": actividad_id})
