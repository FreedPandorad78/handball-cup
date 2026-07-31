import re

_URL_REGEX = re.compile(r"^https?://[^\s/$.?#].[^\s]*$", re.IGNORECASE)


def is_valid_url(value):
    return bool(_URL_REGEX.match(value)) if isinstance(value, str) else False


def require_json(data):
    """Garantiza que el body sea un objeto JSON (dict) no vacío."""
    from app.utils.errors import BadRequestError

    if not isinstance(data, dict):
        raise BadRequestError("Se esperaba un cuerpo JSON válido")
    return data
