from flask import jsonify
from sqlalchemy.exc import DataError


class APIError(Exception):
    """Excepción base de la API. Las subclases definen status_code y code."""

    status_code = 500
    code = "INTERNAL_ERROR"

    def __init__(self, message=None, details=None, status_code=None, code=None):
        super().__init__(message)
        self.message = message or "Error interno del servidor"
        self.details = details
        if status_code is not None:
            self.status_code = status_code
        if code is not None:
            self.code = code

    def to_response(self):
        payload = {
            "success": False,
            "error": {
                "code": self.code,
                "message": self.message,
            },
        }
        if self.details is not None:
            payload["error"]["details"] = self.details
        return jsonify(payload), self.status_code


class BadRequestError(APIError):
    status_code = 400
    code = "BAD_REQUEST"


class UnauthorizedError(APIError):
    status_code = 401
    code = "UNAUTHORIZED"


class NotFoundError(APIError):
    status_code = 404
    code = "NOT_FOUND"


class ConflictError(APIError):
    status_code = 409
    code = "CONFLICT"


class ValidationError(APIError):
    status_code = 422
    code = "VALIDATION_ERROR"

    def __init__(self, message="Datos inválidos", details=None):
        super().__init__(message=message, details=details)


def register_error_handlers(app):
    """Registra los manejadores de error para respuestas JSON consistentes."""

    @app.errorhandler(APIError)
    def handle_api_error(error):
        return error.to_response()

    @app.errorhandler(400)
    def handle_400(error):
        return BadRequestError("Solicitud inválida").to_response()

    @app.errorhandler(404)
    def handle_404(error):
        return NotFoundError("Recurso no encontrado").to_response()

    @app.errorhandler(405)
    def handle_405(error):
        return APIError(
            "Método no permitido", status_code=405, code="METHOD_NOT_ALLOWED"
        ).to_response()

    @app.errorhandler(413)
    def handle_413(error):
        return APIError(
            "El archivo es demasiado grande. El máximo es 10 MB.",
            status_code=413,
            code="PAYLOAD_TOO_LARGE",
        ).to_response()

    @app.errorhandler(DataError)
    def handle_data_error(error):
        # Red de seguridad: un texto más largo que su columna (u otro valor que
        # la base no acepta) que se haya escapado de las validaciones. Sin
        # esto salía 500 «Error interno» y nadie sabía qué corregir.
        from app.extensions import db

        db.session.rollback()
        return ValidationError(
            "Algún dato es demasiado largo o no tiene el formato correcto. "
            "Acórtalo y vuelve a intentar."
        ).to_response()

    @app.errorhandler(500)
    def handle_500(error):
        return APIError().to_response()


def _planillero_sigue_habilitado(jwt_data):
    """Confirma que el planillero del token siga existiendo y activo.

    `activo` solo se consultaba al hacer login, así que desactivar a alguien
    desde el panel no le cortaba el acceso: seguía operando con el token que ya
    tenía hasta que expirara. Con sesiones de 12 horas eso es media jornada de
    torneo con un usuario que ya no debería entrar (un celular perdido, alguien
    que dejó el staff).

    Cuesta una lectura por clave primaria —indexada— en cada petición
    autenticada de un planillero. Los ADMIN no pagan ese costo: su usuario vive
    en variables de entorno, no en la base.
    """
    from app.extensions import db
    from app.models import Planillero

    planillero_id = jwt_data.get("planillero_id")
    if planillero_id is None:
        return False
    planillero = db.session.get(Planillero, planillero_id)
    return planillero is not None and planillero.activo


def register_jwt_handlers(jwt):
    """Respuestas JSON consistentes para errores de autenticación JWT."""

    @jwt.token_verification_loader
    def verificar_token(jwt_header, jwt_data):
        # Se ejecuta en cada verify_jwt_in_request(), así que cubre todas las
        # rutas protegidas sin tener que acordarse de agregarlo una por una.
        from app.models.usuario import RolUsuarioEnum

        rol = jwt_data.get("role")
        if rol == "PLANILLERO":
            return _planillero_sigue_habilitado(jwt_data)
        if rol in {r.value for r in RolUsuarioEnum}:
            # Cuentas de la tabla `usuarios` (organizador, delegado, estadísticas).
            from app.services.usuario_service import usuario_sigue_habilitado

            return usuario_sigue_habilitado(jwt_data.get("usuario_id"), rol)
        # ADMIN: su usuario vive en variables de entorno, no en la base.
        return True

    @jwt.token_verification_failed_loader
    def token_revocado(jwt_header, jwt_data):
        return UnauthorizedError(
            "Tu acceso fue desactivado. Pídele al organizador que te reactive."
        ).to_response()

    @jwt.unauthorized_loader
    def missing_token(reason):
        return UnauthorizedError("Token de autenticación requerido").to_response()

    @jwt.invalid_token_loader
    def invalid_token(reason):
        return UnauthorizedError("Token inválido").to_response()

    @jwt.expired_token_loader
    def expired_token(jwt_header, jwt_payload):
        return UnauthorizedError("Token expirado").to_response()
