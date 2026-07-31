from app.utils.constants import CATEGORIAS_VALIDAS
from app.utils.errors import ValidationError

LIMIT_MAX = 100
LIMIT_DEFAULT = 10


def parse_categoria(value):
    if value and value not in CATEGORIAS_VALIDAS:
        raise ValidationError(
            details={"categoria": f"Valores permitidos: {CATEGORIAS_VALIDAS}"}
        )
    return value or None


def parse_limit(value):
    if value is None:
        return LIMIT_DEFAULT
    try:
        limit = int(value)
    except (ValueError, TypeError):
        raise ValidationError(details={"limit": "Debe ser un entero"})
    if limit <= 0 or limit > LIMIT_MAX:
        raise ValidationError(
            details={"limit": f"Debe estar entre 1 y {LIMIT_MAX}"}
        )
    return limit
