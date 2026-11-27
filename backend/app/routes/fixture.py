from flask import Blueprint, request

from app.schemas.fixture_schema import parse_categoria, validate_config, validate_grupos
from app.services import fixture_service
from app.utils.auth import ROLES_GESTION, role_required
from app.utils.errors import ValidationError
from app.utils.responses import success

fixture_bp = Blueprint("fixture", __name__)


@fixture_bp.get("/fixture")
@role_required(*ROLES_GESTION)
def estado():
    return success(fixture_service.estado())


@fixture_bp.put("/fixture/grupos")
@role_required(*ROLES_GESTION)
def guardar_grupos():
    categoria, grupos = validate_grupos(request.get_json(silent=True))
    return success(fixture_service.guardar_grupos(categoria, grupos))


@fixture_bp.post("/fixture/previsualizar")
@role_required(*ROLES_GESTION)
def previsualizar():
    """Calcula el fixture sin guardar nada."""
    return success(fixture_service.armar(validate_config(request.get_json(silent=True))))


@fixture_bp.post("/fixture/generar")
@role_required(*ROLES_GESTION)
def generar():
    config = validate_config(request.get_json(silent=True))
    return success(fixture_service.generar(config), status_code=201)


@fixture_bp.delete("/fixture")
@role_required(*ROLES_GESTION)
def borrar():
    categoria = parse_categoria(request.args.get("categoria"))
    return success(fixture_service.borrar(categoria))


@fixture_bp.post("/fixture/intercambiar")
@role_required(*ROLES_GESTION)
def intercambiar():
    """`{a, b}`: intercambia día, hora y cancha de dos partidos sin empezar."""
    data = request.get_json(silent=True) or {}
    ids = []
    for clave in ("a", "b"):
        valor = data.get(clave)
        if isinstance(valor, bool) or not isinstance(valor, int):
            raise ValidationError(details={clave: "Falta el partido."})
        ids.append(valor)
    return success(fixture_service.intercambiar(*ids))

