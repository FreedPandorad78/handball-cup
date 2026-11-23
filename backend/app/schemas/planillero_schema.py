from app.schemas import require_json, limitar_largo
from app.utils.constants import MIN_PASSWORD_PLANILLERO
from app.utils.errors import ValidationError


def _validate(data, errors, partial):
    cleaned = {}

    if "nombre" in data or not partial:
        nombre = data.get("nombre")
        if not isinstance(nombre, str) or not nombre.strip():
            errors["nombre"] = "El nombre es obligatorio"
        else:
            cleaned["nombre"] = nombre.strip()

    if "username" in data or not partial:
        username = data.get("username")
        if not isinstance(username, str) or not username.strip():
            errors["username"] = "El usuario es obligatorio"
        elif len(username.strip()) < 3:
            errors["username"] = "El usuario debe tener al menos 3 caracteres"
        else:
            cleaned["username"] = username.strip().lower()

    if not partial:
        password = data.get("password")
        if not isinstance(password, str) or len(password) < MIN_PASSWORD_PLANILLERO:
            errors["password"] = (
                f"La contraseña debe tener al menos {MIN_PASSWORD_PLANILLERO} caracteres"
            )
        else:
            cleaned["password"] = password
    elif "password" in data and data.get("password"):
        if len(data["password"]) < MIN_PASSWORD_PLANILLERO:
            errors["password"] = (
                f"La contraseña debe tener al menos {MIN_PASSWORD_PLANILLERO} caracteres"
            )
        else:
            cleaned["password"] = data["password"]

    if "activo" in data:
        cleaned["activo"] = bool(data.get("activo"))

    limitar_largo(cleaned, errors, {'nombre': 150, 'username': 80})
    return cleaned


def validate_create(data):
    data = require_json(data)
    errors = {}
    cleaned = _validate(data, errors, partial=False)
    if errors:
        raise ValidationError(details=errors)
    return cleaned


def validate_update(data):
    data = require_json(data)
    errors = {}
    cleaned = _validate(data, errors, partial=True)
    if errors:
        raise ValidationError(details=errors)
    if not cleaned:
        raise ValidationError(details={"_": "No se enviaron campos para actualizar"})
    return cleaned
