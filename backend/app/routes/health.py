from pathlib import Path

from flask import Blueprint, jsonify
from sqlalchemy import text

from app.config import BASE_DIR
from app.extensions import db

health_bp = Blueprint("health", __name__)


@health_bp.get("/health")
def health_check():
    """Liveness: el proceso responde. No toca la base a propósito.

    Es el que debe apuntar el health check de Render: si fallara por la base,
    la plataforma reiniciaría el servicio en bucle ante una caída de la DB.
    """
    return jsonify({"status": "ok"}), 200


def _revision_aplicada():
    """Revisión de Alembic que tiene la base, o None si nunca se migró."""
    fila = db.session.execute(
        text("SELECT version_num FROM alembic_version")
    ).first()
    return fila[0] if fila else None


def _revision_esperada():
    """Revisión `head` según los scripts de migración del repositorio."""
    from alembic.script import ScriptDirectory

    migraciones = Path(BASE_DIR) / "migrations"
    return ScriptDirectory(str(migraciones)).get_current_head()


@health_bp.get("/health/db")
def health_db():
    """Readiness: la base conecta **y además está migrada**.

    Antes solo probaba `SELECT 1`. Contra una base sin migrar eso responde
    «ok» igual —conectar se puede, tablas no hay—, así que el servicio se
    reportaba sano mientras cada endpoint devolvía 500. Pasa de verdad cuando
    el `preDeployCommand` no corre (no existe en el plan free de Render) y
    nadie se acuerda de correr `flask db upgrade` a mano.
    """
    try:
        db.session.execute(text("SELECT 1"))
        dialecto = db.engine.dialect.name
    except Exception as exc:  # noqa: BLE001 - cualquier fallo de conexión
        db.session.rollback()
        return (
            jsonify({"status": "error", "database": "error", "detail": str(exc)[:200]}),
            503,
        )

    try:
        aplicada = _revision_aplicada()
    except Exception:  # noqa: BLE001 - ni siquiera existe alembic_version
        db.session.rollback()
        aplicada = None

    if aplicada is None:
        return (
            jsonify(
                {
                    "status": "error",
                    "database": "ok",
                    "dialect": dialecto,
                    "migraciones": "sin aplicar",
                    "detail": "La base no tiene esquema. Corré: flask db upgrade",
                }
            ),
            503,
        )

    try:
        esperada = _revision_esperada()
    except Exception:  # noqa: BLE001 - sin scripts a mano no se puede comparar
        esperada = None

    if esperada is not None and aplicada != esperada:
        return (
            jsonify(
                {
                    "status": "error",
                    "database": "ok",
                    "dialect": dialecto,
                    "migraciones": "pendientes",
                    "revision_aplicada": aplicada,
                    "revision_esperada": esperada,
                    "detail": "Faltan migraciones. Corré: flask db upgrade",
                }
            ),
            503,
        )

    return (
        jsonify(
            {
                "status": "ok",
                "database": "ok",
                "dialect": dialecto,
                "migraciones": "al día",
                "revision": aplicada,
            }
        ),
        200,
    )
