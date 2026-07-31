from flask import jsonify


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

    @app.errorhandler(500)
    def handle_500(error):
        return APIError().to_response()


def register_jwt_handlers(jwt):
    """Respuestas JSON consistentes para errores de autenticación JWT."""

    @jwt.unauthorized_loader
    def missing_token(reason):
        return UnauthorizedError("Token de autenticación requerido").to_response()

    @jwt.invalid_token_loader
    def invalid_token(reason):
        return UnauthorizedError("Token inválido").to_response()

    @jwt.expired_token_loader
    def expired_token(jwt_header, jwt_payload):
        return UnauthorizedError("Token expirado").to_response()
