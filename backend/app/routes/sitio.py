from flask import Blueprint, request

from app.schemas.sitio_schema import validate_sitio
from app.services import sitio_service
from app.utils.auth import ROL_ADMIN, ROLES_GESTION, role_required
from app.utils.responses import success

sitio_bp = Blueprint("sitio", __name__)


@sitio_bp.get("/sitio")
def datos():
    """Contacto, redes y responsable de los datos: los usa el sitio público."""
    return success(sitio_service.datos_publicos())


@sitio_bp.put("/sitio")
@role_required(ROL_ADMIN)
def actualizar():
    """Solo el admin: son los datos oficiales del torneo (y los de la política)."""
    return success(sitio_service.actualizar(validate_sitio(request.get_json(silent=True))))


@sitio_bp.get("/fixture/ajustes")
@role_required(*ROLES_GESTION)
def ajustes_fixture():
    return success({"ajustes": sitio_service.ajustes_fixture()})


@sitio_bp.put("/fixture/ajustes")
@role_required(*ROLES_GESTION)
def guardar_ajustes_fixture():
    """Días, canchas y horas del fixture: compartidos entre organizadores."""
    return success({"ajustes": sitio_service.guardar_ajustes_fixture(request.get_json(silent=True))})
