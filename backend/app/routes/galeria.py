from flask import Blueprint, request

from app.schemas import galeria_schema
from app.schemas.galeria_schema import parse_filtro_anio
from app.schemas.equipo_schema import CATEGORIAS_VALIDAS
from app.services import galeria_service
from app.utils.auth import ROLES_GESTION, role_required
from app.utils.errors import ValidationError
from app.utils.responses import success

galeria_bp = Blueprint("galeria", __name__)


@galeria_bp.get("/galeria")
def listar_fotos():
    anio_raw = request.args.get("anio")
    categoria = request.args.get("categoria")

    anio = parse_filtro_anio(anio_raw) if anio_raw else None
    if categoria and categoria not in CATEGORIAS_VALIDAS:
        raise ValidationError(
            details={"categoria": f"Valores permitidos: {CATEGORIAS_VALIDAS}"}
        )
    return success(galeria_service.list_fotos(anio=anio, categoria=categoria))


@galeria_bp.get("/galeria/anios")
def listar_anios():
    return success(galeria_service.list_anios())


@galeria_bp.post("/galeria")
@role_required(*ROLES_GESTION)
def crear_foto():
    data = galeria_schema.validate_create(request.get_json(silent=True))
    return success(galeria_service.create_foto(data), status_code=201)


@galeria_bp.put("/galeria/<int:foto_id>")
@role_required(*ROLES_GESTION)
def actualizar_foto(foto_id):
    data = galeria_schema.validate_update(request.get_json(silent=True))
    return success(galeria_service.update_foto(foto_id, data))


@galeria_bp.delete("/galeria/<int:foto_id>")
@role_required(*ROLES_GESTION)
def eliminar_foto(foto_id):
    galeria_service.delete_foto(foto_id)
    return success({"deleted": foto_id})
