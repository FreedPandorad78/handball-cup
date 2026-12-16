from flask import Blueprint, request
from flask_jwt_extended import jwt_required

from app.schemas import tiempo_muerto_schema
from app.services import partido_service, tiempo_muerto_service
from app.utils.auth import ROLES_CORRECCION, role_required
from app.utils.responses import success

tiempos_muertos_bp = Blueprint("tiempos_muertos", __name__)


@tiempos_muertos_bp.post("/tiempos-muertos")
@role_required(*ROLES_CORRECCION)
def crear_tiempo_muerto():
    data = tiempo_muerto_schema.validate_create(request.get_json(silent=True))
    partido_service.get_partido_autorizado(data["partido_id"])
    return success(tiempo_muerto_service.create_tiempo_muerto(data), status_code=201)


@tiempos_muertos_bp.delete("/tiempos-muertos/<int:tm_id>")
@role_required(*ROLES_CORRECCION)
def eliminar_tiempo_muerto(tm_id):
    """La mesa (en juego) o Estadísticas (acta reabierta) quita uno anotado por error."""
    from app.extensions import db
    from app.models import TiempoMuerto
    from app.utils.errors import NotFoundError

    tm = db.session.get(TiempoMuerto, tm_id)
    if tm is None:
        raise NotFoundError("Tiempo muerto no encontrado")
    partido_service.get_partido_autorizado(tm.partido_id)
    return success(tiempo_muerto_service.delete_tiempo_muerto(tm_id))
