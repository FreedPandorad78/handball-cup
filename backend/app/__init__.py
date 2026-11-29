import os
from flask import Flask
from flask_cors import CORS

from app.config import (
    BASE_DIR,
    config_by_name,
    cargar_env_files,
    entorno_actual,
    opciones_engine,
    parsear_cors_origins,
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
    transmisiones_bp,
    importacion_bp,
    usuarios_bp,
    inscripciones_bp,
    fixture_bp,
    sitio_bp,
)
from app.services.almacen import configuracion_por_defecto, crear_almacen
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

    # En staging y producción validar() ya exigió que esté definida y que no
    # sea '*'. El default solo aplica en development, donde el frontend corre
    # en localhost con un puerto que cambia seguido.
    cors_origins = parsear_cors_origins(os.environ.get("CORS_ORIGINS", "*"))
    # Content-Disposition expuesto: así el navegador puede leer el nombre de
    # los archivos que se descargan (el Excel del torneo) desde otro dominio.
    CORS(
        app,
        resources={r"/api/*": {"origins": cors_origins}},
        expose_headers=["Content-Disposition"],
    )

    # Tope de cualquier petición: la foto más grande admitida pesa 10 MB.
    # Sin esto, un cuerpo de 500 MB llegaba entero antes de que el código
    # pudiera rechazarlo. Lo excedido responde 413 en JSON (utils/errors.py).
    app.config["MAX_CONTENT_LENGTH"] = 12 * 1024 * 1024

    # Fotos de la inscripción (ver services/almacen.py). Si falta la
    # configuración en un servidor, la app arranca igual: solo las fotos dan 503.
    for clave, valor in configuracion_por_defecto(env, BASE_DIR).items():
        app.config.setdefault(clave, valor)
    app.extensions["almacen"] = crear_almacen(app.config)
    if app.extensions["almacen"] is None:
        app.logger.warning(
            "Almacenamiento de fotos sin configurar (STORAGE_BACKEND=%s): "
            "la inscripción no podrá recibir fotos.",
            app.config["STORAGE_BACKEND"],
        )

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
    app.register_blueprint(transmisiones_bp, url_prefix=api_prefix)
    app.register_blueprint(importacion_bp, url_prefix=api_prefix)
    app.register_blueprint(usuarios_bp, url_prefix=api_prefix)
    app.register_blueprint(inscripciones_bp, url_prefix=api_prefix)
    app.register_blueprint(fixture_bp, url_prefix=api_prefix)
    app.register_blueprint(sitio_bp, url_prefix=api_prefix)

    register_error_handlers(app)
    register_jwt_handlers(jwt)

    _register_cli(app)

    return app


def _register_cli(app):
    """Comandos de línea (semillas)."""
    import click
    from app.services import arbitro_service, seed_demo_service, seed_service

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

    @app.cli.command("seed-demo-base")
    def seed_demo_base_cmd():
        """Crea los equipos demo faltantes (categorías/grupos). Idempotente."""
        norm = seed_demo_service.normalizar_grupos()
        creados, existentes, detalle = seed_demo_service.seed_demo_base()
        if norm["equipos"] or norm["partidos"]:
            click.echo(
                f"Consolidado en Grupo A -> equipos: {norm['equipos']}, "
                f"partidos: {norm['partidos']}"
            )
        click.echo(f"Equipos demo -> creados: {creados}, ya existían: {existentes}")
        for d in detalle:
            click.echo(f"    + {d}")

    @app.cli.command("seed-demo-planteles")
    def seed_demo_planteles_cmd():
        """Completa los planteles a 12-15 jugadores por equipo. Idempotente."""
        creados, completados, ya_ok, avisos = seed_demo_service.seed_demo_planteles()
        click.echo(
            f"Jugadores creados: {creados} "
            f"(equipos completados: {completados}, ya estaban OK: {ya_ok})"
        )
        for a in avisos:
            click.echo(f"    ! {a}")

    @app.cli.command("seed-demo")
    def seed_demo_cmd():
        """Semilla demo completa: equipos faltantes + planteles. Idempotente."""
        r = seed_demo_service.seed_demo()
        eq, pl, norm = r["equipos"], r["planteles"], r["grupos_normalizados"]
        if norm["equipos"] or norm["partidos"]:
            click.echo(
                f"Consolidado en Grupo A -> equipos: {norm['equipos']}, "
                f"partidos: {norm['partidos']}"
            )
        click.echo(f"Equipos demo -> creados: {eq['creados']}, ya existían: {eq['ya_existian']}")
        for d in eq["detalle"]:
            click.echo(f"    + {d}")
        click.echo(
            f"Planteles   -> jugadores creados: {pl['jugadores_creados']} "
            f"(equipos completados: {pl['equipos_completados']}, "
            f"ya estaban OK: {pl['equipos_ya_completos']})"
        )
        for a in pl["avisos"]:
            click.echo(f"    ! {a}")

    @app.cli.command("seed-actividades")
    @click.option(
        "--desde",
        default=None,
        help="Viernes de apertura (YYYY-MM-DD). Por defecto 2026-08-07.",
    )
    def seed_actividades_cmd(desde):
        """Carga la agenda de actividades del torneo (no partidos). Idempotente."""
        try:
            creadas, existentes, detalle = seed_demo_service.seed_actividades(desde)
        except ValueError as e:
            raise click.ClickException(str(e))
        click.echo(f"Actividades -> creadas: {creadas}, ya existían: {existentes}")
        for d in detalle:
            click.echo(f"    + {d}")

    @app.cli.command("seed-fixture")
    @click.option("--rondas", default=3, help="Partidos por equipo (default 3).")
    @click.option("--desde", default=None, help="Primer día de juego (YYYY-MM-DD).")
    @click.option("--hasta", default=None, help="Día de finales (YYYY-MM-DD).")
    @click.option(
        "--libre",
        default=None,
        help="Día sin partidos, p. ej. el recreativo (YYYY-MM-DD).",
    )
    def seed_fixture_cmd(rondas, desde, hasta, libre):
        """Genera el fixture demo con actas y marcadores realistas. Idempotente."""
        from datetime import datetime as _dt

        from app.services import seed_fixture_service

        def _f(v):
            return _dt.strptime(v, "%Y-%m-%d").date() if v else None

        try:
            r = seed_fixture_service.generar_fixture(
                rondas=rondas,
                fecha_inicio=_f(desde),
                fecha_fin=_f(hasta),
                fecha_finales=_f(hasta),
                dias_sin_partidos=[_f(libre)] if libre else None,
            )
        except ValueError as e:
            raise click.ClickException(str(e))
        click.echo(
            f"Partidos -> creados: {r['creados']}, omitidos: {r['omitidos']}"
        )
        click.echo(
            f"Jornadas: {r['dias']} días ({r['desde']} a {r['hasta']}); "
            f"finales el {r['finales']}"
        )

    @app.cli.command("limpiar-demo")
    @click.option(
        "--confirmar",
        is_flag=True,
        help="Borra de verdad. Sin este flag solo muestra qué borraría.",
    )
    def limpiar_demo_cmd(confirmar):
        """Borra los datos de la demo (origen no nulo). Simula si no se confirma."""
        conteo = seed_demo_service.contar_demo()
        total = sum(conteo.values())

        if total == 0:
            click.echo("No hay datos de demo: la base ya está limpia.")
            return

        click.echo("Marcado como demo:")
        for nombre, n in conteo.items():
            click.echo(f"    {nombre:11} {n}")

        # Un equipo demo usado por un partido real rompería la clave foránea.
        conflictos = seed_demo_service.equipos_demo_en_uso_real()
        if conflictos:
            click.echo("")
            click.echo(
                "ABORTADO: hay partidos REALES que usan equipos de la demo. "
                "Corrige esos partidos (o marca esos equipos como reales) antes "
                "de limpiar:"
            )
            for c in conflictos:
                click.echo(
                    f"    partido {c['partido_id']} ({c['fecha']}): "
                    f"{c['local']} vs {c['visitante']}"
                )
            raise SystemExit(1)

        if not confirmar:
            click.echo("")
            click.echo(
                "Simulación: no se borró nada. Vuelve a correrlo con --confirmar "
                "para borrarlo de verdad (haz un respaldo antes: "
                "ver docs/DB_BACKUP_RESTORE.md)."
            )
            return

        borrado = seed_demo_service.limpiar_demo()
        click.echo("")
        click.echo("Borrado:")
        for nombre, n in borrado.items():
            click.echo(f"    {nombre:16} {n}")

    @app.cli.command("validar-datos")
    def validar_datos_cmd():
        """Valida consistencia: categorías, grupos, planteles y dorsales."""
        checks, resumen = seed_demo_service.validar_datos()
        click.echo("VALIDACIONES")
        for nombre, ok, detalle in checks:
            click.echo(f"  [{'OK ' if ok else 'FAIL'}] {nombre} -> {detalle}")
        click.echo("\nRESUMEN POR CATEGORÍA / GRUPO")
        for f in resumen["por_categoria_grupo"]:
            click.echo(
                f"  {f['categoria']:20} Grupo {f['grupo']:2} "
                f"equipos={f['equipos']:3}  jugadores={f['jugadores']:4}"
            )
        click.echo(
            f"\nTOTAL equipos={resumen['equipos_total']} "
            f"(demo: {resumen['equipos_demo']})  "
            f"jugadores={resumen['jugadores_total']} "
            f"(demo: {resumen['jugadores_demo']})"
        )
        if not all(ok for _, ok, _ in checks):
            raise SystemExit(1)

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
