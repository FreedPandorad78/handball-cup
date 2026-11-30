import io

from flask import Blueprint, current_app, request, send_file
from flask_jwt_extended import get_jwt_identity

from app.models import EstadoInscripcionEnum
from app.schemas import inscripcion_schema
from app.services import inscripcion_service
from app.services.imagenes import MAX_BYTES_FOTO
from app.utils import rate_limit
from app.utils.auth import (
    ROL_DELEGADO,
    ROLES_GESTION,
    current_role,
    es_gestion,
    ip_cliente,
    respuesta_token_usuario,
    role_required,
    usuario_actual_id,
)
from app.utils.constants import CATEGORIAS_VALIDAS
from app.utils.errors import APIError, ValidationError
from app.utils.responses import success

inscripciones_bp = Blueprint("inscripciones", __name__)

# El entrenador maneja las suyas; la gestión ve y corrige todas.
ROLES_INSCRIPCION = (ROL_DELEGADO, *ROLES_GESTION)
ESTADOS = [e.value for e in EstadoInscripcionEnum]


def _actor():
    return {"usuario_id": usuario_actual_id(), "gestion": es_gestion()}


def _tipo_foto(tipo):
    if tipo not in inscripcion_schema.FOTOS_VALIDAS:
        raise ValidationError(details={"tipo": "La foto debe ser «cara», «documento» o «reverso»."})
    return tipo


# --- Público ----------------------------------------------------------------


@inscripciones_bp.get("/inscripcion/estado")
def estado():
    """Si las inscripciones están abiertas (para mostrar o no el botón)."""
    return success(inscripcion_service.estado_publico())


@inscripciones_bp.post("/inscripcion/registro")
def registro():
    """El entrenador crea su cuenta con el código del torneo y entra directo."""
    # Cuenta TODOS los intentos por IP (no solo los fallidos, como el login):
    # crear cuentas en masa es justamente lo que hay que frenar.
    clave = f"registro|{ip_cliente()}"
    espera = rate_limit.segundos_de_bloqueo(clave)
    if espera:
        raise APIError(
            "Hubo demasiados intentos de registro desde esta conexión. "
            f"Espera {max(1, round(espera / 60))} minuto(s) y vuelve a intentar.",
            status_code=429,
            code="TOO_MANY_REQUESTS",
        )
    rate_limit.registrar_fallo(clave)

    data = inscripcion_schema.validate_registro(request.get_json(silent=True))
    usuario = inscripcion_service.registrar_delegado(data)
    return success(respuesta_token_usuario(usuario), status_code=201)


# --- Configuración (gestión) -----------------------------------------------


@inscripciones_bp.get("/inscripcion/config")
@role_required(*ROLES_GESTION)
def ver_config():
    return success(inscripcion_service.get_config().to_dict(incluir_codigo=True))


@inscripciones_bp.put("/inscripcion/config")
@role_required(*ROLES_GESTION)
def actualizar_config():
    data = inscripcion_schema.validate_config(request.get_json(silent=True))
    return success(inscripcion_service.actualizar_config(data))


# --- Inscripciones ------------------------------------------------------------


@inscripciones_bp.get("/inscripciones")
@role_required(*ROLES_INSCRIPCION)
def listar():
    estado = request.args.get("estado")
    categoria = request.args.get("categoria")
    if estado and estado not in ESTADOS:
        raise ValidationError(details={"estado": f"Valores permitidos: {ESTADOS}"})
    if categoria and categoria not in CATEGORIAS_VALIDAS:
        raise ValidationError(details={"categoria": f"Valores permitidos: {CATEGORIAS_VALIDAS}"})
    return success(inscripcion_service.listar(_actor(), estado=estado, categoria=categoria))


@inscripciones_bp.post("/inscripciones")
@role_required(*ROLES_INSCRIPCION)
def crear():
    """El entrenador, para sí. La gestión, a nombre de un entrenador (`delegado_id`)."""
    body = request.get_json(silent=True)
    data = inscripcion_schema.validate_inscripcion(body)
    return success(
        inscripcion_service.crear(_actor(), data, delegado_id=body.get("delegado_id")),
        status_code=201,
    )


@inscripciones_bp.get("/inscripcion/entrenadores")
@role_required(*ROLES_GESTION)
def entrenadores():
    """Cuentas de entrenador, para elegir a nombre de quién inscribir."""
    return success(inscripcion_service.listar_entrenadores())


@inscripciones_bp.post("/inscripcion/entrenadores")
@role_required(*ROLES_GESTION)
def crear_entrenador():
    """Plan B: el organizador crea la cuenta de un entrenador. Solo de
    entrenador: las demás cuentas siguen siendo del ADMIN (/usuarios)."""
    data = inscripcion_schema.validate_entrenador_por_gestion(request.get_json(silent=True))
    return success(inscripcion_service.crear_entrenador_por_gestion(data), status_code=201)


@inscripciones_bp.get("/inscripciones/<int:inscripcion_id>")
@role_required(*ROLES_INSCRIPCION)
def obtener(inscripcion_id):
    return success(inscripcion_service.detalle(_actor(), inscripcion_id))


@inscripciones_bp.put("/inscripciones/<int:inscripcion_id>")
@role_required(*ROLES_INSCRIPCION)
def actualizar(inscripcion_id):
    data = inscripcion_schema.validate_inscripcion(request.get_json(silent=True), partial=True)
    return success(inscripcion_service.actualizar(_actor(), inscripcion_id, data))


@inscripciones_bp.delete("/inscripciones/<int:inscripcion_id>")
@role_required(*ROLES_INSCRIPCION)
def eliminar(inscripcion_id):
    inscripcion_service.eliminar(_actor(), inscripcion_id)
    return success({"deleted": inscripcion_id})


@inscripciones_bp.post("/inscripciones/<int:inscripcion_id>/enviar")
@role_required(*ROLES_INSCRIPCION)
def enviar(inscripcion_id):
    data = request.get_json(silent=True) or {}
    return success(
        inscripcion_service.enviar(_actor(), inscripcion_id, data.get("acepta_politica"))
    )


# --- Personas -------------------------------------------------------------------


@inscripciones_bp.post("/inscripciones/<int:inscripcion_id>/personas")
@role_required(*ROLES_INSCRIPCION)
def agregar_persona(inscripcion_id):
    data = inscripcion_schema.validate_persona(request.get_json(silent=True))
    return success(
        inscripcion_service.agregar_persona(_actor(), inscripcion_id, data), status_code=201
    )


@inscripciones_bp.put("/inscripciones/<int:inscripcion_id>/personas/<int:persona_id>")
@role_required(*ROLES_INSCRIPCION)
def actualizar_persona(inscripcion_id, persona_id):
    return success(
        inscripcion_service.actualizar_persona(
            _actor(), inscripcion_id, persona_id, request.get_json(silent=True)
        )
    )


@inscripciones_bp.delete("/inscripciones/<int:inscripcion_id>/personas/<int:persona_id>")
@role_required(*ROLES_INSCRIPCION)
def eliminar_persona(inscripcion_id, persona_id):
    inscripcion_service.eliminar_persona(_actor(), inscripcion_id, persona_id)
    return success({"deleted": persona_id})


# --- Fotos ----------------------------------------------------------------------


@inscripciones_bp.put("/inscripciones/<int:inscripcion_id>/personas/<int:persona_id>/fotos/<tipo>")
@role_required(*ROLES_INSCRIPCION)
def subir_foto(inscripcion_id, persona_id, tipo):
    _tipo_foto(tipo)
    if (request.content_length or 0) > MAX_BYTES_FOTO + 64 * 1024:
        raise ValidationError(details={"archivo": "La foto pesa más de 10 MB."})
    archivo = request.files.get("foto")
    if archivo is None:
        raise ValidationError(details={"archivo": "Adjunta la foto."})
    contenido = archivo.read(MAX_BYTES_FOTO + 1)
    return success(
        inscripcion_service.subir_foto(_actor(), inscripcion_id, persona_id, tipo, contenido)
    )


@inscripciones_bp.get("/inscripciones/<int:inscripcion_id>/personas/<int:persona_id>/fotos/<tipo>")
@role_required(*ROLES_INSCRIPCION)
def ver_foto(inscripcion_id, persona_id, tipo):
    _tipo_foto(tipo)
    contenido = inscripcion_service.leer_foto(_actor(), inscripcion_id, persona_id, tipo)
    if tipo in ("documento", "reverso"):
        # Rastro de quién mira documentos de identidad (datos de menores).
        current_app.logger.info(
            "Documento visto: inscripcion=%s persona=%s por %s (%s)",
            inscripcion_id,
            persona_id,
            get_jwt_identity(),
            current_role(),
        )
    respuesta = send_file(io.BytesIO(contenido), mimetype="image/jpeg")
    # Nada de caché: ni el navegador ni un proxy deben guardar estas fotos.
    respuesta.headers["Cache-Control"] = "private, no-store"
    return respuesta


# --- Revisión (gestión) ----------------------------------------------------------


@inscripciones_bp.post("/inscripciones/<int:inscripcion_id>/observar")
@role_required(*ROLES_GESTION)
def observar(inscripcion_id):
    """`{observacion, personas: [{id, observacion}]}` → OBSERVADA."""
    data = inscripcion_schema.validate_observar(request.get_json(silent=True))
    return success(
        inscripcion_service.observar(_actor(), inscripcion_id, data, get_jwt_identity())
    )


@inscripciones_bp.post("/inscripciones/<int:inscripcion_id>/aprobar")
@role_required(*ROLES_GESTION)
def aprobar(inscripcion_id):
    """`{grupo?}` → APROBADA: crea el Equipo y sus Jugadores."""
    data = inscripcion_schema.validate_aprobar(request.get_json(silent=True) or {})
    return success(
        inscripcion_service.aprobar(_actor(), inscripcion_id, data, get_jwt_identity())
    )


# --- Números de camiseta del equipo aprobado (entrenador o gestión) -------------


@inscripciones_bp.get("/inscripciones/<int:inscripcion_id>/camisetas")
@role_required(*ROLES_INSCRIPCION)
def camisetas(inscripcion_id):
    return success(inscripcion_service.camisetas(_actor(), inscripcion_id))


@inscripciones_bp.put("/inscripciones/<int:inscripcion_id>/camisetas")
@role_required(*ROLES_INSCRIPCION)
def actualizar_camisetas(inscripcion_id):
    """`{jugadores: [{id, numero_camiseta|null}]}`: pone o cambia números."""
    cambios = inscripcion_schema.validate_camisetas(request.get_json(silent=True))
    return success(inscripcion_service.actualizar_camisetas(_actor(), inscripcion_id, cambios))


@inscripciones_bp.put("/inscripcion/entrenadores/<int:usuario_id>/clave")
@role_required(*ROLES_GESTION)
def clave_entrenador(usuario_id):
    """`{password}`: el entrenador olvidó su clave y la gestión le pone una nueva.
    Solo cuentas de entrenador; las demás siguen siendo del ADMIN."""
    data = request.get_json(silent=True) or {}
    return success(inscripcion_service.cambiar_clave_entrenador(usuario_id, data.get("password")))

