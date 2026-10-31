from flask import Blueprint, request
from flask_jwt_extended import jwt_required

from app.schemas import evento_schema
from app.services import evento_service, partido_service
from app.models.partido import EstadoPartidoEnum
from app.utils.errors import ValidationError
from app.utils.auth import ROL_ADMIN, ROL_PLANILLERO, current_role, role_required
from app.utils.responses import success

eventos_bp = Blueprint("eventos", __name__)


@eventos_bp.get("/eventos")
@jwt_required(optional=True)
def listar_eventos():
    raw = request.args.get("partido_id")
    if raw is None:
        raise ValidationError(
            details={"partido_id": "El filtro partido_id es obligatorio"}
        )
    try:
        partido_id = int(raw)
    except ValueError:
        raise ValidationError(details={"partido_id": "Debe ser un entero"})

    # Regla del acta: el público solo ve los eventos cuando el partido finalizó.
    # El planillero cuenta como público aquí; su planilla lee el acta.
    es_admin = current_role() == ROL_ADMIN
    partido = partido_service.get_partido_or_404(partido_id)
    if not es_admin and partido.estado != EstadoPartidoEnum.FINALIZADO:
        return success([])

    return success(evento_service.list_eventos(partido_id))


@eventos_bp.post("/eventos")
@role_required(ROL_ADMIN, ROL_PLANILLERO)
def crear_evento():
    data = evento_schema.validate_create(request.get_json(silent=True))
    partido_service.get_partido_autorizado(data["partido_id"])
    return success(evento_service.create_evento(data), status_code=201)


@eventos_bp.delete("/eventos/<int:evento_id>")
@role_required(ROL_ADMIN, ROL_PLANILLERO)
def eliminar_evento(evento_id):
    evento = evento_service.get_evento_or_404(evento_id)
    partido_service.get_partido_autorizado(evento.partido_id)
    return success(evento_service.delete_evento(evento_id))


@eventos_bp.post("/eventos/deshacer")
@role_required(ROL_ADMIN, ROL_PLANILLERO)
def deshacer_evento():
    data = request.get_json(silent=True) or {}
    partido_id = data.get("partido_id")
    if not isinstance(partido_id, int):
        raise ValidationError(details={"partido_id": "partido_id es obligatorio"})
    partido_service.get_partido_autorizado(partido_id)
    return success(evento_service.deshacer_ultimo_evento(partido_id))
