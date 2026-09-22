from flask import Blueprint, request

from app.schemas.estadisticas_schema import parse_categoria, parse_limit
from app.services import estadisticas_service
from app.utils.responses import success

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
