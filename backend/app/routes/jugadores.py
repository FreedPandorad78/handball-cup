from flask import Blueprint, request

from app.utils.auth import ROLES_GESTION, role_required
from app.schemas import jugador_schema
from app.schemas.equipo_schema import CATEGORIAS_VALIDAS
from app.services import jugador_service
from app.utils.errors import ValidationError
from app.utils.responses import success

jugadores_bp = Blueprint("jugadores", __name__)


def _parse_equipo_id():
    raw = request.args.get("equipo_id")
    if raw is None:
        return None
    try:
        return int(raw)
    except ValueError:
        raise ValidationError(details={"equipo_id": "Debe ser un entero"})


@jugadores_bp.get("/jugadores")
def listar_jugadores():
    equipo_id = _parse_equipo_id()
    categoria = request.args.get("categoria")
    if categoria and categoria not in CATEGORIAS_VALIDAS:
        raise ValidationError(
            details={"categoria": f"Valores permitidos: {CATEGORIAS_VALIDAS}"}
        )
    return success(
        jugador_service.list_jugadores(equipo_id=equipo_id, categoria=categoria)
    )


@jugadores_bp.get("/jugadores/<int:jugador_id>")
def obtener_jugador(jugador_id):
    return success(jugador_service.get_jugador(jugador_id))


@jugadores_bp.post("/jugadores")
@role_required(*ROLES_GESTION)
def crear_jugador():
    data = jugador_schema.validate_create(request.get_json(silent=True))
    return success(jugador_service.create_jugador(data), status_code=201)


@jugadores_bp.put("/jugadores/<int:jugador_id>")
@role_required(*ROLES_GESTION)
def actualizar_jugador(jugador_id):
    data = jugador_schema.validate_update(request.get_json(silent=True))
    return success(jugador_service.update_jugador(jugador_id, data))


@jugadores_bp.delete("/jugadores/<int:jugador_id>")
@role_required(*ROLES_GESTION)
def eliminar_jugador(jugador_id):
    jugador_service.delete_jugador(jugador_id)
    return success({"deleted": jugador_id})
