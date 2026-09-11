"""Los healthchecks deben distinguir «conecta» de «está lista para servir»."""

from sqlalchemy import text


def test_liveness_no_toca_la_base(client):
    """Render apunta acá: si dependiera de la base, reiniciaría en bucle."""
    r = client.get("/api/v1/health")
    assert r.status_code == 200
    assert r.get_json() == {"status": "ok"}


def test_readiness_ok_con_la_base_al_dia(client):
    r = client.get("/api/v1/health/db")
    assert r.status_code == 200
    cuerpo = r.get_json()
    assert cuerpo["status"] == "ok"
    assert cuerpo["database"] == "ok"


def test_readiness_falla_si_la_base_no_tiene_esquema(client, app):
    """Antes devolvía 200: conectar se puede aunque no haya tablas, así que el
    servicio se reportaba sano mientras cada endpoint daba 500."""
    from app.extensions import db

    with app.app_context():
        db.drop_all()
        db.session.execute(text("DROP TABLE IF EXISTS alembic_version"))
        db.session.commit()

    r = client.get("/api/v1/health/db")
    assert r.status_code == 503
    cuerpo = r.get_json()
    assert cuerpo["migraciones"] == "sin aplicar"
    assert "flask db upgrade" in cuerpo["detail"]


def test_readiness_avisa_si_faltan_migraciones(client, app):
    """Una revisión vieja en alembic_version = deploy a medio migrar."""
    from app.extensions import db

    with app.app_context():
        db.session.execute(text("DROP TABLE IF EXISTS alembic_version"))
        db.session.execute(text("CREATE TABLE alembic_version (version_num VARCHAR(32))"))
        db.session.execute(
            text("INSERT INTO alembic_version (version_num) VALUES ('revision-vieja')")
        )
        db.session.commit()

    r = client.get("/api/v1/health/db")
    assert r.status_code == 503
    cuerpo = r.get_json()
    assert cuerpo["migraciones"] == "pendientes"
    assert cuerpo["revision_aplicada"] == "revision-vieja"
    assert cuerpo["revision_esperada"]  # la head real del repositorio
