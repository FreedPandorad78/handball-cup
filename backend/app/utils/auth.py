from functools import wraps

from flask import current_app, request
from flask_jwt_extended import (
    create_access_token,
    get_jwt,
    get_jwt_identity,
    verify_jwt_in_request,
)

from app.utils.errors import APIError

ROL_ADMIN = "ADMIN"
ROL_PLANILLERO = "PLANILLERO"
# Cuentas de la tabla `usuarios` (las crea el ADMIN desde el panel).
ROL_ORGANIZADOR = "ORGANIZADOR"
ROL_DELEGADO = "DELEGADO"
ROL_ESTADISTICAS = "ESTADISTICAS"

# Quienes administran el torneo. El ORGANIZADOR puede todo lo del ADMIN menos
# manejar cuentas (usuarios y planilleros) y reabrir actas: esas rutas siguen
# con `role_required(ROL_ADMIN)` a secas.
ROLES_GESTION = (ROL_ADMIN, ROL_ORGANIZADOR)
# Quienes pueden operar la planilla de un partido.
ROLES_PLANILLA = (ROL_ADMIN, ROL_ORGANIZADOR, ROL_PLANILLERO)
# Además de la mesa, Estadísticas corrige actas: compara la planilla física con
# la digital y, si no coinciden, reabre el acta y la arregla en la misma
# planilla. Solo actas REABIERTAS (ver exigir_acceso_al_partido), nunca un
# partido en juego.
ROLES_CORRECCION = (*ROLES_PLANILLA, ROL_ESTADISTICAS)
# Quienes reabren un acta cerrada para corregirla.
ROLES_REABRIR = (ROL_ADMIN, ROL_ESTADISTICAS)


def role_required(*roles):
    """Exige un JWT válido cuyo claim `role` esté entre `roles`."""

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            claims = get_jwt()
            if claims.get("role") not in roles:
                raise APIError(
                    "No tienes permiso para realizar esta acción",
                    status_code=403,
                    code="FORBIDDEN",
                )
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def planillero_actual_id():
    """ID del planillero autenticado (None si el token es de ADMIN o no hay)."""
    try:
        claims = get_jwt()
    except Exception:
        return None
    if claims.get("role") != ROL_PLANILLERO:
        return None
    return claims.get("planillero_id")


def exigir_acceso_al_partido(partido):
    """Un planillero solo puede tocar el acta de los partidos que tiene asignados.

    Hasta ahora bastaba con tener el rol PLANILLERO para editar CUALQUIER acta
    en curso: el de la cancha 2 podía registrar goles en el partido de la
    cancha 1 sin darse cuenta.

    Un partido SIN mesa asignada queda abierto a cualquier planillero. Es
    deliberado: al activar esta regla ningún partido tiene asignación todavía,
    y bloquearlos a todos dejaría el torneo sin poder planillar.
    """
    claims = get_jwt()
    if claims.get("role") in ROLES_GESTION:
        return
    if claims.get("role") == ROL_ESTADISTICAS:
        # Estadísticas corrige, no planilla: solo un acta que se reabrió para
        # corregirla. Un partido en juego es de la mesa.
        from app.models.partido import EstadoPartidoEnum

        estado = getattr(partido.estado, "value", partido.estado)
        if estado == EstadoPartidoEnum.EN_CURSO.value and partido.acta_reabierta():
            return
        raise APIError(
            "Solo puedes corregir un acta reabierta. Ábrela desde «Verificación».",
            status_code=403,
            code="FORBIDDEN",
        )

    asignados = {a.planillero_id for a in partido.planilleros_asignados}
    if not asignados:
        return

    if claims.get("planillero_id") not in asignados:
        raise APIError(
            "No estás asignado a la mesa de este partido. "
            "Pídele al organizador que te asigne para poder planillarlo.",
            status_code=403,
            code="FORBIDDEN",
        )


def actor_actual():
    """(usuario, rol) de quien hace la petición. Para el rastro de auditoría.

    Devuelve (None, None) si no hay token: los servicios se llaman también
    desde los comandos de semilla y desde los tests, donde no hay petición
    HTTP. Ahí el evento queda sin autor, que es la verdad —no lo registró
    ninguna persona— y no una excepción a mitad de una siembra.
    """
    try:
        claims = get_jwt()
    except Exception:
        return None, None
    return get_jwt_identity(), claims.get("role")


def current_role():
    """Rol del token actual (o None si no hay/es inválido)."""
    try:
        verify_jwt_in_request(optional=True)
        return get_jwt().get("role")
    except Exception:
        return None


def es_gestion():
    """True si el token actual es de ADMIN u ORGANIZADOR.

    Es la vara para ver lo que el público no ve (marcadores en vivo,
    actividades ocultas, eventos borrados). El planillero, el delegado y el de
    estadísticas cuentan como público para estas lecturas.
    """
    return current_role() in ROLES_GESTION


def usuario_actual_id():
    """ID de la cuenta (tabla `usuarios`) del token, o None (admin, planillero)."""
    try:
        return get_jwt().get("usuario_id")
    except Exception:
        return None


def respuesta_token_usuario(usuario):
    """Respuesta de login para una cuenta de `usuarios` (mismo formato que el
    resto del login). La usa también el registro del entrenador, que entra
    directo sin pasar por la pantalla de login."""
    rol = usuario.rol.value if hasattr(usuario.rol, "value") else usuario.rol
    token = create_access_token(
        identity=usuario.username,
        additional_claims={"role": rol, "usuario_id": usuario.id},
    )
    return {"access_token": token, "token_type": "bearer", "role": rol}


def ip_cliente():
    """IP real del cliente, sin confiar en nada que él pueda escribir.

    Antes se tomaba el primer valor de X-Forwarded-For, que lo controla el
    cliente: mandando uno distinto en cada intento, el freno nunca se activaba.
    Ver CLIENT_IP_HEADER en config.py.
    """
    header = current_app.config.get("CLIENT_IP_HEADER")
    if header:
        valor = (request.headers.get(header) or "").strip()
        if valor:
            return valor
    return request.remote_addr or "?"
