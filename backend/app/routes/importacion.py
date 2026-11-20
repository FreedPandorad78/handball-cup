from flask import Blueprint, request, send_file
import io

from app.services import importacion_service
from app.utils.auth import ROLES_GESTION, role_required
from app.utils.errors import ValidationError
from app.utils.responses import success

importacion_bp = Blueprint("importacion", __name__)

_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@importacion_bp.get("/importar/plantilla")
@role_required(*ROLES_GESTION)
def descargar_plantilla():
    return send_file(
        io.BytesIO(importacion_service.generar_plantilla()),
        mimetype=_XLSX,
        as_attachment=True,
        download_name="plantilla-equipos-jugadores.xlsx",
    )


@importacion_bp.post("/importar")
@role_required(*ROLES_GESTION)
def importar():
    """Sin `confirmar` solo revisa el archivo; con `confirmar=1` lo guarda."""
    # Se corta antes de leer el cuerpo: no tiene sentido recibir 50 MB para
    # rechazarlos después.
    if (request.content_length or 0) > importacion_service.MAX_BYTES + 64 * 1024:
        raise ValidationError(details={"archivo": "El archivo pesa más de 2 MB."})

    archivo = request.files.get("archivo")
    if archivo is None:
        raise ValidationError(details={"archivo": "Adjunta el archivo Excel (.xlsx)"})
    contenido = archivo.read(importacion_service.MAX_BYTES + 1)

    if request.args.get("confirmar") in ("1", "true"):
        return success(importacion_service.importar(contenido), status_code=201)
    return success(importacion_service.previsualizar(contenido))
