from flask import Blueprint, request
from flask_jwt_extended import jwt_required

from app.schemas import partido_schema
from app.schemas.partido_schema import (
    CATEGORIAS_VALIDAS,
    ESTADOS_VALIDOS,
    parse_filtro_fecha,
)
from app.services import partido_service
from app.utils.errors import ValidationError
from app.utils.responses import success

partidos_bp = Blueprint("partidos", __name__)


@partidos_bp.get("/partidos")
def listar_partidos():
    categoria = request.args.get("categoria")
    estado = request.args.get("estado")
    fecha_raw = request.args.get("fecha")

    if categoria and categoria not in CATEGORIAS_VALIDAS:
        raise ValidationError(
            details={"categoria": f"Valores permitidos: {CATEGORIAS_VALIDAS}"}
        )
    if estado and estado not in ESTADOS_VALIDOS:
        raise ValidationError(
            details={"estado": f"Valores permitidos: {ESTADOS_VALIDOS}"}
        )
    fecha = parse_filtro_fecha(fecha_raw) if fecha_raw else None

    return success(
        partido_service.list_partidos(
            categoria=categoria, estado=estado, fecha=fecha
        )
    )


@partidos_bp.get("/partidos/<int:partido_id>")
def obtener_partido(partido_id):
    return success(partido_service.get_partido(partido_id))


@partidos_bp.post("/partidos")
@jwt_required()
def crear_partido():
    data = partido_schema.validate_create(request.get_json(silent=True))
    return success(partido_service.create_partido(data), status_code=201)


@partidos_bp.put("/partidos/<int:partido_id>")
@jwt_required()
def actualizar_partido(partido_id):
    data = partido_schema.validate_update(request.get_json(silent=True))
    return success(partido_service.update_partido(partido_id, data))


@partidos_bp.delete("/partidos/<int:partido_id>")
@jwt_required()
def eliminar_partido(partido_id):
    partido_service.delete_partido(partido_id)
    return success({"deleted": partido_id})
