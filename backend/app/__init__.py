import os
from flask import Flask
from flask_cors import CORS

from app.config import (
    config_by_name,
    cargar_env_files,
    entorno_actual,
    opciones_engine,
    resolver_database_uri,
)
from app.extensions import db, migrate, jwt
from app.routes import (
    auth_bp,
    health_bp,
    protected_bp,
    equipos_bp,
    jugadores_bp,
    partidos_bp,
    eventos_bp,
    estadisticas_bp,
    tiempos_muertos_bp,
    galeria_bp,
    arbitros_bp,
    agenda_bp,
    planilleros_bp,
)
from app.utils.errors import register_error_handlers, register_jwt_handlers


def create_app(env: str = None) -> Flask:
    app = Flask(__name__)

    env = env or entorno_actual()
    cargar_env_files(env)

    config_cls = config_by_name[env]
    app.config.from_object(config_cls)
    config_cls.validar(env)

    # La conexión se resuelve acá (no al importar config) para que un entorno
    # mal configurado no rompa a los demás y el error salga con contexto.
    uri = resolver_database_uri(env)
    app.config["SQLALCHEMY_DATABASE_URI"] = uri
    app.config["SQLALCHEMY_ENGINE_OPTIONS"] = opciones_engine(uri)

    cors_origins_raw = os.environ.get("CORS_ORIGINS", "*")
    cors_origins = (
        "*"
        if cors_origins_raw.strip() == "*"
        else [o.strip() for o in cors_origins_raw.split(",") if o.strip()]
    )
    CORS(app, resources={r"/api/*": {"origins": cors_origins}})

    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)

    # Importar modelos para que Alembic los detecte en las migraciones
    from app.models import (  # noqa: F401
        Equipo,
        Jugador,
        Partido,
        Evento,
        TiempoMuerto,
        GaleriaFoto,
        Arbitro,
        ActividadAgenda,
        Planillero,
    )

    api_prefix = "/api/v1"
    app.register_blueprint(health_bp, url_prefix=api_prefix)
    app.register_blueprint(auth_bp, url_prefix=api_prefix)
    app.register_blueprint(protected_bp, url_prefix=api_prefix)
    app.register_blueprint(equipos_bp, url_prefix=api_prefix)
    app.register_blueprint(jugadores_bp, url_prefix=api_prefix)
    app.register_blueprint(partidos_bp, url_prefix=api_prefix)
    app.register_blueprint(eventos_bp, url_prefix=api_prefix)
    app.register_blueprint(estadisticas_bp, url_prefix=api_prefix)
    app.register_blueprint(tiempos_muertos_bp, url_prefix=api_prefix)
    app.register_blueprint(galeria_bp, url_prefix=api_prefix)
    app.register_blueprint(arbitros_bp, url_prefix=api_prefix)
    app.register_blueprint(agenda_bp, url_prefix=api_prefix)
    app.register_blueprint(planilleros_bp, url_prefix=api_prefix)

    register_error_handlers(app)
    register_jwt_handlers(jwt)

    _register_cli(app)

    return app


def _register_cli(app):
    """Comandos de línea (semillas)."""
    import click
    from app.services import arbitro_service, seed_service

    @app.cli.command("seed-arbitros")
    def seed_arbitros_cmd():
        """Crea los 8 árbitros oficiales (idempotente)."""
        creados = arbitro_service.seed_arbitros()
        click.echo(f"Árbitros creados: {creados}")

    @app.cli.command("seed-2023")
    def seed_2023_cmd():
        """Carga los equipos confirmados de la edición 2023 (idempotente)."""
        creados, existentes = seed_service.seed_2023()
        click.echo(f"Equipos 2023 -> creados: {creados}, ya existían: {existentes}")

    @app.cli.command("seed-all")
    def seed_all_cmd():
        """Ejecuta todas las semillas (idempotente): equipos 2023 + árbitros + planillero."""
        r = seed_service.seed_all()
        eq, arb = r["equipos_2023"], r["arbitros"]
        click.echo(
            f"Equipos 2023 -> creados: {eq['creados']}, ya existían: {eq['ya_existian']}"
        )
        click.echo(f"Árbitros    -> creados: {arb['creados']}")
        click.echo(f"Planillero  -> {r['planillero']}")
        cat = r["catalogos"]
        click.echo(f"Categorías  -> {', '.join(cat['categorias'])}")
        click.echo(f"Grupos      -> {', '.join(cat['grupos']) or '(sin equipos)'}")
        for nombre, total in cat["equipos_por_categoria"].items():
            click.echo(f"    {nombre}: {total} equipos")

    @app.cli.command("crear-planillero")
    @click.argument("username")
    @click.argument("password")
    @click.option("--nombre", default=None, help="Nombre visible del planillero")
    def crear_planillero_cmd(username, password, nombre):
        """Crea un planillero: flask crear-planillero <usuario> <clave>."""
        from app.services import planillero_service

        planillero_service.create_planillero(
            {"username": username, "password": password, "nombre": nombre or username}
        )
        click.echo(f"Planillero '{username}' creado.")
