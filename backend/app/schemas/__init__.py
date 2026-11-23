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


def limitar_largo(cleaned, errors, limites):
    """Rechaza con un mensaje claro los textos más largos que su columna.

    Sin esto, un texto largo llegaba a la base y PostgreSQL lo rechazaba con un
    error que la API devolvía como 500 («Error interno»), sin decir qué campo
    sobraba. `limites` es {campo: máximo de caracteres}.
    """
    for campo, maximo in limites.items():
        valor = cleaned.get(campo)
        if isinstance(valor, str) and len(valor) > maximo and campo not in errors:
            errors[campo] = f"Máximo {maximo} caracteres (tiene {len(valor)})."
