from flask import Blueprint, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity

protected_bp = Blueprint("protected", __name__)


@protected_bp.get("/protected/me")
@jwt_required()
def me():
    identity = get_jwt_identity()
    return jsonify({"identity": identity, "role": "admin"}), 200
