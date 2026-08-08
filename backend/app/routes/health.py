from flask import Blueprint, jsonify
from sqlalchemy import text

from app.extensions import db

health_bp = Blueprint("health", __name__)


@health_bp.get("/health")
def health_check():
    """Liveness: el proceso responde. No toca la base a propósito.

    Es el que debe apuntar el health check de Render: si fallara por la base,
    la plataforma reiniciaría el servicio en bucle ante una caída de la DB.
    """
    return jsonify({"status": "ok"}), 200


@health_bp.get("/health/db")
def health_db():
    """Readiness: valida que la conexión a la base funcione de verdad."""
    try:
        db.session.execute(text("SELECT 1"))
        dialecto = db.engine.dialect.name
        return jsonify({"status": "ok", "database": "ok", "dialect": dialecto}), 200
    except Exception as exc:  # noqa: BLE001 - reportamos cualquier fallo de conexión
        db.session.rollback()
        return (
            jsonify({"status": "error", "database": "error", "detail": str(exc)[:200]}),
            503,
        )
