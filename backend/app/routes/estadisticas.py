import io
from datetime import date

from flask import Blueprint, request, send_file

from app.schemas.estadisticas_schema import parse_categoria, parse_limit
from app.services import estadisticas_service, reportes_service
from app.utils.auth import ROL_ESTADISTICAS, ROLES_GESTION, role_required
from app.utils.responses import success

_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
# Quién baja los reportes: la gestión y la persona de estadísticas.
ROLES_REPORTES = (*ROLES_GESTION, ROL_ESTADISTICAS)

estadisticas_bp = Blueprint("estadisticas", __name__)


@estadisticas_bp.get("/estadisticas/goleadores")
def goleadores():
    categoria = parse_categoria(request.args.get("categoria"))
    limit = parse_limit(request.args.get("limit"))
    grupo = request.args.get("grupo") or None
    return success(
        estadisticas_service.goleadores(categoria=categoria, limit=limit, grupo=grupo)
    )


@estadisticas_bp.get("/estadisticas/posiciones")
def posiciones():
    categoria = parse_categoria(request.args.get("categoria"))
    grupo = request.args.get("grupo") or None
    return success(estadisticas_service.posiciones(categoria=categoria, grupo=grupo))


@estadisticas_bp.get("/estadisticas/resumen")
def resumen():
    """Cifras de cabecera para la portada, sin bajar el fixture completo."""
    return success(estadisticas_service.resumen())


@estadisticas_bp.get("/reportes/torneo.xlsx")
@role_required(*ROLES_REPORTES)
def reporte_torneo():
    """Excel del torneo: posiciones, goleadores, resultados, jugadores y jugadas.

    Solo datos públicos del torneo; nada de la inscripción privada.
    """
    categoria = parse_categoria(request.args.get("categoria"))
    sufijo = f"-{categoria.lower().replace('_', '-')}" if categoria else ""
    respuesta = send_file(
        io.BytesIO(reportes_service.libro_torneo(categoria=categoria)),
        mimetype=_XLSX,
        as_attachment=True,
        download_name=f"medellin-handball-cup{sufijo}-{date.today().isoformat()}.xlsx",
    )
    respuesta.headers["Cache-Control"] = "private, no-store"
    return respuesta
