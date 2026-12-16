from flask import Blueprint, request
from flask_jwt_extended import get_jwt_identity, jwt_required

from app.schemas import partido_schema
from app.schemas.partido_schema import (
    CATEGORIAS_VALIDAS,
    ESTADOS_VALIDOS,
    parse_filtro_fecha,
)
from app.services import partido_service, planillero_service
from app.utils.auth import (
    ROL_ESTADISTICAS,
    ROLES_CORRECCION,
    ROLES_GESTION,
    ROLES_PLANILLA,
    ROLES_REABRIR,
    current_role,
    es_gestion,
    planillero_actual_id,
    role_required,
)
from app.utils.errors import APIError, ConflictError, ValidationError
from app.utils.responses import success

partidos_bp = Blueprint("partidos", __name__)


@partidos_bp.get("/partidos")
@jwt_required(optional=True)
def listar_partidos():
    categoria = request.args.get("categoria")
    grupo = request.args.get("grupo")
    estado = request.args.get("estado")
    fecha_raw = request.args.get("fecha")
    # ?mios=1 -> solo los partidos de la mesa del planillero autenticado.
    # Para ADMIN (o sin token) no aplica: planillero_actual_id() devuelve None.
    solo_mios = request.args.get("mios") in ("1", "true", "True")

    if categoria and categoria not in CATEGORIAS_VALIDAS:
        raise ValidationError(
            details={"categoria": f"Valores permitidos: {CATEGORIAS_VALIDAS}"}
        )
    if estado and estado not in ESTADOS_VALIDOS:
        raise ValidationError(
            details={"estado": f"Valores permitidos: {ESTADOS_VALIDOS}"}
        )
    fecha = parse_filtro_fecha(fecha_raw) if fecha_raw else None
    planillero_id = planillero_actual_id() if solo_mios else None

    return success(
        partido_service.list_partidos(
            categoria=categoria,
            estado=estado,
            fecha=fecha,
            grupo=grupo,
            # El planillero sí ve el marcador de los partidos de su planilla.
            public=not (es_gestion() or planillero_id is not None),
            planillero_id=planillero_id,
        )
    )


@partidos_bp.get("/partidos/<int:partido_id>")
@jwt_required(optional=True)
def obtener_partido(partido_id):
    return success(partido_service.get_partido(partido_id, public=not es_gestion()))


@partidos_bp.post("/partidos")
@role_required(*ROLES_GESTION)
def crear_partido():
    data = partido_schema.validate_create(request.get_json(silent=True))
    return success(partido_service.create_partido(data), status_code=201)


@partidos_bp.put("/partidos/<int:partido_id>")
@role_required(*ROLES_GESTION)
def actualizar_partido(partido_id):
    data = partido_schema.validate_update(request.get_json(silent=True))
    return success(partido_service.update_partido(partido_id, data))


@partidos_bp.delete("/partidos/<int:partido_id>")
@role_required(*ROLES_GESTION)
def eliminar_partido(partido_id):
    partido_service.delete_partido(partido_id)
    return success({"deleted": partido_id})


# --- Flujo de estado / cronómetro (privado) ------------------------------

@partidos_bp.post("/partidos/<int:partido_id>/iniciar")
@role_required(*ROLES_PLANILLA)
def iniciar(partido_id):
    partido_service.get_partido_autorizado(partido_id)
    return success(partido_service.iniciar_partido(partido_id))


@partidos_bp.post("/partidos/<int:partido_id>/fin-primer-tiempo")
@role_required(*ROLES_PLANILLA)
def fin_primer_tiempo(partido_id):
    partido_service.get_partido_autorizado(partido_id)
    return success(partido_service.fin_primer_tiempo(partido_id))


@partidos_bp.post("/partidos/<int:partido_id>/iniciar-segundo-tiempo")
@role_required(*ROLES_PLANILLA)
def iniciar_segundo_tiempo(partido_id):
    partido_service.get_partido_autorizado(partido_id)
    return success(partido_service.iniciar_segundo_tiempo(partido_id))


@partidos_bp.post("/partidos/<int:partido_id>/finalizar")
@role_required(*ROLES_CORRECCION)
def finalizar(partido_id):
    partido_service.get_partido_autorizado(partido_id)
    data = request.get_json(silent=True) or {}
    planillero_nombre = data.get("planillero_nombre")
    observaciones = data.get("observaciones")
    return success(
        partido_service.finalizar_partido(
            partido_id,
            planillero_nombre,
            observaciones,
            data.get("mvp_jugador_id"),
            data.get("lanzamientos_7m"),
        )
    )


@partidos_bp.post("/partidos/<int:partido_id>/reabrir")
@role_required(*ROLES_REABRIR)
def reabrir(partido_id):
    """Reabre un acta finalizada para corregirla. ADMIN o Estadísticas."""
    data = request.get_json(silent=True) or {}
    quien = (
        f"{get_jwt_identity()} (Estadísticas)"
        if current_role() == ROL_ESTADISTICAS
        else "un administrador"
    )
    return success(partido_service.reabrir_partido(partido_id, data.get("motivo"), quien))


@partidos_bp.get("/partidos/verificacion")
@role_required(*ROLES_GESTION, ROL_ESTADISTICAS)
def para_verificar():
    """Actas para comparar con la planilla física (?fecha=AAAA-MM-DD)."""
    fecha_raw = request.args.get("fecha")
    fecha = parse_filtro_fecha(fecha_raw) if fecha_raw else None
    return success(partido_service.listar_para_verificar(fecha))


@partidos_bp.post("/partidos/<int:partido_id>/verificacion")
@role_required(*ROLES_GESTION, ROL_ESTADISTICAS)
def verificar(partido_id):
    data = request.get_json(silent=True) or {}
    return success(
        partido_service.verificar_partido(
            partido_id, data.get("estado"), data.get("nota"), get_jwt_identity()
        )
    )


@partidos_bp.get("/partidos/<int:partido_id>/acta")
@role_required(*ROLES_PLANILLA, ROL_ESTADISTICAS)
def acta(partido_id):
    if current_role() == ROL_ESTADISTICAS:
        # Estadísticas lee actas (para verificarlas, imprimirlas o pasarlas a
        # PDF), sin importar qué mesa tiene el partido: las terminadas y las
        # que reabrió para corregir. Un partido en juego no: ve lo mismo que
        # el público, que no ve el marcador en vivo.
        partido = partido_service.get_partido_or_404(partido_id)
        if not (partido.esta_finalizado or partido.acta_reabierta()):
            raise APIError(
                "El acta se puede ver cuando el partido termina.",
                status_code=403,
                code="FORBIDDEN",
            )
    else:
        partido_service.get_partido_autorizado(partido_id)
    # ?incluir_eliminados=1 agrega los eventos borrados con su rastro (quién y
    # cuándo). Es para resolver impugnaciones, así que lo ve el organizador y
    # no el planillero: a este último mostrarle goles tachados en plena cancha
    # solo lo confunde.
    incluir = (
        request.args.get("incluir_eliminados") in ("1", "true", "True")
        and (es_gestion() or current_role() == ROL_ESTADISTICAS)
    )
    cuerpo, status = success(
        partido_service.get_acta(partido_id, incluir_eliminados=incluir)
    )
    # La planilla relee el acta cada pocos segundos para enterarse de lo que
    # anota el otro planillero. Con el ETag, si nada cambió el servidor
    # responde 304 sin cuerpo (el navegador reusa su copia) y el celular no
    # baja 20-30 KB en cada vuelta. «no-cache» obliga a preguntar SIEMPRE: la
    # copia nunca se usa sin revalidarla; «private», que ningún proxy la guarde.
    cuerpo.status_code = status
    cuerpo.headers["Cache-Control"] = "private, no-cache"
    cuerpo.add_etag()
    return cuerpo.make_conditional(request)


@partidos_bp.post("/partidos/<int:partido_id>/planilleros")
@role_required(*ROLES_GESTION)
def asignar_planilleros(partido_id):
    """Define la mesa del partido: 1 planillero y, opcional, un respaldo."""
    data = request.get_json(silent=True) or {}
    return success(
        planillero_service.asignar_planilleros(partido_id, data.get("planilleros"))
    )


@partidos_bp.get("/partidos/<int:partido_id>/detalle")
@jwt_required(optional=True)
def detalle(partido_id):
    return success(
        partido_service.get_detalle(partido_id, public=not es_gestion())
    )


@partidos_bp.put("/partidos/<int:partido_id>/camisetas")
@role_required(*ROLES_CORRECCION)
def camisetas_del_partido(partido_id):
    """`{jugadores: [{id, numero_camiseta|null}]}`: la mesa pone o corrige los
    números de los jugadores de ESTE partido (los ve en cancha). Antes o durante
    el partido; con el acta cerrada, no."""
    from app.schemas.inscripcion_schema import validate_camisetas
    from app.services import jugador_service

    partido = partido_service.get_partido_autorizado(partido_id)
    if partido.esta_finalizado:
        raise ConflictError("El acta ya está cerrada: los números se corrigen en Jugadores.")
    cambios = validate_camisetas(request.get_json(silent=True))
    return success(
        jugador_service.actualizar_camisetas([partido.equipo_local_id, partido.equipo_visitante_id], cambios)
    )

