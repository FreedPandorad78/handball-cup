from functools import wraps

from flask_jwt_extended import get_jwt, verify_jwt_in_request

from app.utils.errors import APIError

ROL_ADMIN = "ADMIN"
ROL_PLANILLERO = "PLANILLERO"


def role_required(*roles):
    """Exige un JWT válido cuyo claim `role` esté entre `roles`."""

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            claims = get_jwt()
            if claims.get("role") not in roles:
                raise APIError(
                    "No tienes permiso para realizar esta acción",
                    status_code=403,
                    code="FORBIDDEN",
                )
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def current_role():
    """Rol del token actual (o None si no hay/es inválido)."""
    try:
        verify_jwt_in_request(optional=True)
        return get_jwt().get("role")
    except Exception:
        return None
