from flask import Blueprint, jsonify
from flask_jwt_extended import jwt_required, get_jwt, get_jwt_identity

protected_bp = Blueprint("protected", __name__)


@protected_bp.get("/protected/me")
@jwt_required()
def me():
    return jsonify(
        {"identity": get_jwt_identity(), "role": get_jwt().get("role")}
    ), 200
