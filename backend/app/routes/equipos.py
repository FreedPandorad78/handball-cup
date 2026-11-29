from flask import Blueprint, request

from app.schemas import equipo_schema
from app.schemas.equipo_schema import CATEGORIAS_VALIDAS
from app.services import equipo_service
from app.utils.auth import ROLES_GESTION, role_required
from app.utils.errors import ValidationError
from app.utils.responses import success

equipos_bp = Blueprint("equipos", __name__)


@equipos_bp.get("/equipos")
def listar_equipos():
    categoria = request.args.get("categoria")
    grupo = request.args.get("grupo")
    anio_raw = request.args.get("anio_edicion")
    if categoria and categoria not in CATEGORIAS_VALIDAS:
        raise ValidationError(
            details={"categoria": f"Valores permitidos: {CATEGORIAS_VALIDAS}"}
        )
    anio_edicion = None
    if anio_raw:
        try:
            anio_edicion = int(anio_raw)
        except ValueError:
            raise ValidationError(
                details={"anio_edicion": "Debe ser un entero"}
            )
    return success(
        equipo_service.list_equipos(
            categoria=categoria, grupo=grupo, anio_edicion=anio_edicion
        )
    )


@equipos_bp.get("/equipos/elegibles")
def listar_equipos_elegibles():
    """Equipos que pueden disputar un partido de esa categoría/grupo/edición.

    `categoria` es obligatoria: sin ella no hay conjunto elegible y devolver la
    lista completa es justo lo que hacía imposible elegir bien (hay nombres
    repetidos entre categorías, p. ej. CORAZONISTA MED_A existe en las 4).
    """
    categoria = (request.args.get("categoria") or "").strip().upper()
    grupo = (request.args.get("grupo") or "").strip().upper() or None
    anio_raw = request.args.get("anio_edicion")

    if not categoria:
        raise ValidationError(details={"categoria": "Es obligatoria"})
    if categoria not in CATEGORIAS_VALIDAS:
        raise ValidationError(
            details={"categoria": f"Valores permitidos: {CATEGORIAS_VALIDAS}"}
        )

    anio_edicion = None
    if anio_raw:
        try:
            anio_edicion = int(anio_raw)
        except ValueError:
            raise ValidationError(details={"anio_edicion": "Debe ser un entero"})

    return success(
        equipo_service.list_equipos(
            categoria=categoria, grupo=grupo, anio_edicion=anio_edicion
        )
    )


@equipos_bp.get("/equipos/<int:equipo_id>")
def obtener_equipo(equipo_id):
    return success(equipo_service.get_equipo(equipo_id))


@equipos_bp.post("/equipos")
@role_required(*ROLES_GESTION)
def crear_equipo():
    data = equipo_schema.validate_create(request.get_json(silent=True))
    return success(equipo_service.create_equipo(data), status_code=201)


@equipos_bp.put("/equipos/<int:equipo_id>")
@role_required(*ROLES_GESTION)
def actualizar_equipo(equipo_id):
    data = equipo_schema.validate_update(request.get_json(silent=True))
    return success(equipo_service.update_equipo(equipo_id, data))


@equipos_bp.delete("/equipos/<int:equipo_id>")
@role_required(*ROLES_GESTION)
def eliminar_equipo(equipo_id):
    equipo_service.delete_equipo(equipo_id)
    return success({"deleted": equipo_id})
