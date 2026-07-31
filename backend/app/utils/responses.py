from flask import jsonify


def success(data, status_code=200):
    """Respuesta JSON de éxito con formato consistente."""
    return jsonify({"success": True, "data": data}), status_code
