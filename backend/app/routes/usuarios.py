from flask import Blueprint, request

from app.schemas import usuario_schema
from app.services import usuario_service
from app.utils.auth import ROL_ADMIN, role_required
from app.utils.errors import ValidationError
from app.utils.responses import success

usuarios_bp = Blueprint("usuarios", __name__)

# Manejar cuentas es lo único que el ORGANIZADOR no puede hacer: todas estas
# rutas son solo del ADMIN.


@usuarios_bp.get("/usuarios")
@role_required(ROL_ADMIN)
def listar():
    rol = request.args.get("rol")
    if rol and rol not in usuario_schema.ROLES_USUARIO:
        raise ValidationError(
            details={"rol": f"Valores permitidos: {usuario_schema.ROLES_USUARIO}"}
        )
    return success(usuario_service.list_usuarios(rol=rol))


@usuarios_bp.post("/usuarios")
@role_required(ROL_ADMIN)
def crear():
    data = usuario_schema.validate_create(request.get_json(silent=True))
    return success(usuario_service.create_usuario(data), status_code=201)


@usuarios_bp.put("/usuarios/<int:usuario_id>")
@role_required(ROL_ADMIN)
def actualizar(usuario_id):
    data = usuario_schema.validate_update(request.get_json(silent=True))
    return success(usuario_service.update_usuario(usuario_id, data))


@usuarios_bp.delete("/usuarios/<int:usuario_id>")
@role_required(ROL_ADMIN)
def eliminar(usuario_id):
    usuario_service.delete_usuario(usuario_id)
    return success({"deleted": usuario_id})
