from app.models.usuario import RolUsuarioEnum
from app.schemas import require_json
from app.utils.constants import MIN_PASSWORD_PLANILLERO
from app.utils.errors import ValidationError

ROLES_USUARIO = [r.value for r in RolUsuarioEnum]
# Misma regla de contraseña que los planilleros: una sola política en el panel.
MIN_PASSWORD = MIN_PASSWORD_PLANILLERO


def _error_password():
    return f"La contraseña debe tener al menos {MIN_PASSWORD} caracteres"


def _validate(data, errors, partial):
    cleaned = {}

    if "nombre" in data or not partial:
        nombre = data.get("nombre")
        if not isinstance(nombre, str) or not nombre.strip():
            errors["nombre"] = "El nombre es obligatorio"
        elif len(nombre.strip()) > 150:
            errors["nombre"] = "El nombre no puede pasar de 150 caracteres"
        else:
            cleaned["nombre"] = nombre.strip()

    if "username" in data or not partial:
        username = data.get("username")
        if not isinstance(username, str) or not username.strip():
            errors["username"] = "El usuario es obligatorio"
        elif len(username.strip()) < 3:
            errors["username"] = "El usuario debe tener al menos 3 caracteres"
        elif len(username.strip()) > 80:
            errors["username"] = "El usuario no puede pasar de 80 caracteres"
        elif any(c.isspace() for c in username.strip()):
            errors["username"] = "El usuario no puede tener espacios"
        else:
            # En minúscula: el celular pone mayúscula inicial al escribir y el
            # login de estas cuentas compara en minúscula.
            cleaned["username"] = username.strip().lower()

    if "rol" in data or not partial:
        rol = data.get("rol")
        if rol not in ROLES_USUARIO:
            errors["rol"] = f"Rol inválido. Permitidos: {ROLES_USUARIO}"
        else:
            cleaned["rol"] = rol

    password = data.get("password")
    if not partial or password:
        if not isinstance(password, str) or len(password) < MIN_PASSWORD:
            errors["password"] = _error_password()
        else:
            cleaned["password"] = password

    if "activo" in data:
        cleaned["activo"] = bool(data.get("activo"))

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
