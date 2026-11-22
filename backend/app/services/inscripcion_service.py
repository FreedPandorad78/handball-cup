"""Inscripción de equipos: registro del entrenador, equipos, personas y fotos.

Quién ve qué:
  - El DELEGADO (entrenador) solo ve y toca SUS inscripciones. Las ajenas le
    responden 404, no 403: así ni siquiera confirma que existen.
  - La gestión (ADMIN, ORGANIZADOR) ve todas y puede corregirlas (plan B para
    el entrenador que no se las arregla con el celular).

Cuándo se puede editar: solo en BORRADOR («Sin enviar») u OBSERVADA («Hay que
corregir algo»). Una vez ENVIADA queda congelada hasta que la revisen.
"""

import hmac
import unicodedata
import uuid
from datetime import datetime, timezone

from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import (
    ConfigInscripcion,
    EstadoInscripcionEnum,
    Inscripcion,
    InscripcionPersona,
    RolUsuarioEnum,
    TipoPersonaEnum,
    Usuario,
)
from app.schemas import inscripcion_schema
from app.services import almacen as almacen_mod
from app.services.imagenes import procesar_foto
from app.services.usuario_service import validar_username_libre
from app.utils.constants import (
    MAX_ASISTENTES_INSCRIPCION,
    MAX_INSCRIPCIONES_POR_DELEGADO,
    MAX_JUGADORES_INSCRIPCION,
    VERSION_POLITICA_PRIVACIDAD,
)
from app.utils.errors import APIError, ConflictError, NotFoundError, ValidationError

MAX_POR_TIPO = {
    TipoPersonaEnum.JUGADOR.value: MAX_JUGADORES_INSCRIPCION,
    TipoPersonaEnum.ENTRENADOR.value: 1,
    TipoPersonaEnum.ASISTENTE.value: MAX_ASISTENTES_INSCRIPCION,
}
NOMBRE_TIPO = {
    TipoPersonaEnum.JUGADOR.value: "jugadores",
    TipoPersonaEnum.ENTRENADOR.value: "entrenador",
    TipoPersonaEnum.ASISTENTE.value: "asistentes técnicos",
}
COLUMNA_FOTO = {"cara": "foto_cara_key", "documento": "foto_documento_key"}


def _ahora():
    return datetime.now(timezone.utc)


def _valor(x):
    return x.value if hasattr(x, "value") else x


def _normalizar(texto):
    """Para comparar nombres de equipo: sin tildes, mayúsculas, espacios simples."""
    sin_tildes = "".join(
        c for c in unicodedata.normalize("NFD", texto or "") if unicodedata.category(c) != "Mn"
    )
    return " ".join(sin_tildes.upper().split())


class InscripcionesCerradas(APIError):
    status_code = 409
    code = "INSCRIPCIONES_CERRADAS"

    def __init__(self):
        super().__init__(
            "Las inscripciones no están abiertas en este momento. "
            "Consulta las fechas con la organización del torneo."
        )


# --- Configuración ----------------------------------------------------------


def get_config():
    """La fila única de configuración; se crea cerrada la primera vez."""
    config = db.session.get(ConfigInscripcion, 1)
    if config is None:
        config = ConfigInscripcion(id=1, abiertas=False)
        db.session.add(config)
        db.session.commit()
    return config


def inscripciones_abiertas():
    config = get_config()
    return bool(config.abiertas and config.codigo)


def estado_publico():
    """Lo que ve cualquiera: si se puede inscribir. Nunca el código."""
    config = get_config()
    return {"abiertas": inscripciones_abiertas(), "anio_edicion": config.anio_edicion}


def actualizar_config(data):
    config = get_config()
    for campo in ("abiertas", "codigo", "anio_edicion"):
        if campo in data:
            setattr(config, campo, data[campo])
    if config.abiertas and not config.codigo:
        db.session.rollback()
        raise ValidationError(
            details={"codigo": "Define el código del torneo antes de abrir las inscripciones."}
        )
    db.session.commit()
    return config.to_dict(incluir_codigo=True)


def _codigo_correcto(recibido):
    esperado = get_config().codigo or ""
    a = recibido.strip().upper().encode("utf-8")
    b = esperado.strip().upper().encode("utf-8")
    return bool(b) and hmac.compare_digest(a, b)


# --- Registro del entrenador -----------------------------------------------


def registrar_delegado(data):
    """Crea la cuenta del entrenador. Su usuario es su correo."""
    if not inscripciones_abiertas():
        raise InscripcionesCerradas()
    if not _codigo_correcto(data["codigo"]):
        raise ValidationError(
            details={"codigo": "El código del torneo no es correcto. Revísalo con la organización."}
        )
    try:
        validar_username_libre(data["correo"])
    except ConflictError:
        raise ConflictError(
            "Ya hay una cuenta con ese correo. Si es tuya, entra con tu contraseña; "
            "si no la recuerdas, pídele a la organización que te la cambie."
        )

    usuario = Usuario(
        nombre=data["nombre"],
        username=data["correo"],
        rol=RolUsuarioEnum.DELEGADO,
        telefono=data["telefono"],
        activo=True,
        politica_version=VERSION_POLITICA_PRIVACIDAD,
        politica_aceptada_at=_ahora(),
    )
    usuario.set_password(data["password"])
    db.session.add(usuario)
    db.session.commit()
    return usuario


# --- Acceso -----------------------------------------------------------------


def _query_visibles(actor):
    query = Inscripcion.query
    if not actor["gestion"]:
        query = query.filter(Inscripcion.delegado_id == actor["usuario_id"])
    return query


def get_inscripcion(actor, inscripcion_id, *, bloquear=False):
    """La inscripción si `actor` puede verla; 404 si no existe o es ajena.

    `bloquear` toma un candado de fila (Postgres) para que dos altas
    simultáneas no pasen juntas el tope de 16 jugadores.
    """
    query = _query_visibles(actor).filter(Inscripcion.id == inscripcion_id)
    if bloquear:
        query = query.with_for_update()
    inscripcion = query.first()
    if inscripcion is None:
        raise NotFoundError("Inscripción no encontrada")
    return inscripcion


def _exigir_editable(inscripcion):
    if not inscripcion.editable:
        estado = _valor(inscripcion.estado)
        if estado == EstadoInscripcionEnum.ENVIADA.value:
            raise ConflictError(
                "La inscripción ya fue enviada y está en revisión. "
                "Si necesitas cambiar algo, escríbele a la organización."
            )
        raise ConflictError("La inscripción ya fue aprobada y no se puede modificar.")


def get_persona(inscripcion, persona_id):
    for persona in inscripcion.personas:
        if persona.id == persona_id:
            return persona
    raise NotFoundError("Persona no encontrada en esta inscripción")


# --- Inscripciones ------------------------------------------------------------


def listar(actor, estado=None, categoria=None):
    query = _query_visibles(actor)
    if estado:
        query = query.filter(Inscripcion.estado == estado)
    if categoria:
        query = query.filter(Inscripcion.categoria == categoria)
    filas = query.order_by(Inscripcion.categoria, Inscripcion.nombre_equipo).all()
    return [i.to_dict(incluir_personas=False) for i in filas]


def _validar_nombre_libre(nombre, categoria, excluir_id=None):
    """Dos equipos con el mismo nombre en la misma categoría confunden a todos
    (fixture, planilla, tabla). Se compara sin tildes ni mayúsculas."""
    clave = _normalizar(nombre)
    for otra in Inscripcion.query.filter(Inscripcion.categoria == categoria).all():
        if otra.id != excluir_id and _normalizar(otra.nombre_equipo) == clave:
            raise ConflictError(
                f"Ya hay un equipo llamado «{otra.nombre_equipo}» en esa categoría. "
                "Si es otro equipo, agrégale algo que lo distinga (por ejemplo «A» o «B»)."
            )


def crear(actor, data):
    """Abre una inscripción nueva del entrenador `actor` (la ruta solo deja
    entrar a DELEGADO; crear a nombre de otro es de la fase D)."""
    if not inscripciones_abiertas():
        raise InscripcionesCerradas()
    cuantas = Inscripcion.query.filter_by(delegado_id=actor["usuario_id"]).count()
    if cuantas >= MAX_INSCRIPCIONES_POR_DELEGADO:
        raise ConflictError(
            f"Una cuenta puede inscribir hasta {MAX_INSCRIPCIONES_POR_DELEGADO} equipos. "
            "Si necesitas más, escríbele a la organización."
        )
    _validar_nombre_libre(data["nombre_equipo"], data["categoria"])
    inscripcion = Inscripcion(
        delegado_id=actor["usuario_id"],
        nombre_equipo=data["nombre_equipo"],
        categoria=data["categoria"],
        estado=EstadoInscripcionEnum.BORRADOR,
    )
    db.session.add(inscripcion)
    db.session.commit()
    return inscripcion.to_dict()


def actualizar(actor, inscripcion_id, data):
    inscripcion = get_inscripcion(actor, inscripcion_id)
    _exigir_editable(inscripcion)
    nombre = data.get("nombre_equipo", inscripcion.nombre_equipo)
    categoria = data.get("categoria", _valor(inscripcion.categoria))
    _validar_nombre_libre(nombre, categoria, excluir_id=inscripcion.id)
    inscripcion.nombre_equipo = nombre
    inscripcion.categoria = categoria
    db.session.commit()
    return inscripcion.to_dict()


def eliminar(actor, inscripcion_id):
    inscripcion = get_inscripcion(actor, inscripcion_id)
    if _valor(inscripcion.estado) != EstadoInscripcionEnum.BORRADOR.value:
        raise ConflictError(
            "Solo se puede borrar una inscripción que todavía no se ha enviado."
        )
    claves = [getattr(p, col) for p in inscripcion.personas for col in COLUMNA_FOTO.values()]
    db.session.delete(inscripcion)
    db.session.commit()
    almacen_mod.borrar_sin_fallar(claves)


def enviar(actor, inscripcion_id, acepta_politica):
    inscripcion = get_inscripcion(actor, inscripcion_id)
    _exigir_editable(inscripcion)
    # Una OBSERVADA se puede reenviar aunque ya hayan cerrado: es una
    # corrección que pidió la organización, no una inscripción nueva.
    es_correccion = _valor(inscripcion.estado) == EstadoInscripcionEnum.OBSERVADA.value
    if not es_correccion and not inscripciones_abiertas():
        raise InscripcionesCerradas()
    faltan = inscripcion.faltantes()
    if faltan:
        raise ValidationError(
            message="Todavía falta información para enviar la inscripción.",
            details={"faltantes": faltan},
        )
    if acepta_politica is not True:
        raise ValidationError(
            details={
                "acepta_politica": "Debes autorizar el tratamiento de los datos del equipo para enviarla."
            }
        )
    inscripcion.politica_version = VERSION_POLITICA_PRIVACIDAD
    inscripcion.politica_aceptada_at = _ahora()
    inscripcion.enviada_at = _ahora()
    inscripcion.estado = EstadoInscripcionEnum.ENVIADA
    db.session.commit()
    return inscripcion.to_dict()


# --- Personas -----------------------------------------------------------------


def _validar_cupo(inscripcion, tipo):
    tope = MAX_POR_TIPO[tipo]
    if len(inscripcion.personas_de(tipo)) >= tope:
        if tipo == TipoPersonaEnum.ENTRENADOR.value:
            raise ConflictError("El entrenador ya está registrado en este equipo.")
        raise ConflictError(f"Ya tienes el máximo de {tope} {NOMBRE_TIPO[tipo]} en este equipo.")


def _validar_unicos(inscripcion, cambios, persona=None):
    """Camiseta y documento únicos dentro del equipo, con mensaje claro (la
    base también lo garantiza, pero con un error que el entrenador no entiende)."""
    for otra in inscripcion.personas:
        if persona is not None and otra.id == persona.id:
            continue
        camiseta = cambios.get("numero_camiseta")
        if camiseta is not None and otra.numero_camiseta == camiseta:
            raise ConflictError(f"La camiseta {camiseta} ya la tiene {otra.nombre}.")
        tipo_doc = cambios.get("tipo_documento", _valor(persona.tipo_documento) if persona else None)
        numero = cambios.get("numero_documento", persona.numero_documento if persona else None)
        if (
            numero
            and otra.numero_documento == numero
            and _valor(otra.tipo_documento) == tipo_doc
        ):
            raise ConflictError(f"Ese documento ya está registrado para {otra.nombre}.")


def _commit_con_unicos():
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ConflictError(
            "Ese número de camiseta o de documento ya está en el equipo. Revisa los datos."
        )


def agregar_persona(actor, inscripcion_id, data):
    inscripcion = get_inscripcion(actor, inscripcion_id, bloquear=True)
    _exigir_editable(inscripcion)
    _validar_cupo(inscripcion, data["tipo"])
    _validar_unicos(inscripcion, data)
    persona = InscripcionPersona(inscripcion=inscripcion, **data)
    db.session.add(persona)
    _commit_con_unicos()
    return persona.to_dict()


def actualizar_persona(actor, inscripcion_id, persona_id, payload):
    inscripcion = get_inscripcion(actor, inscripcion_id)
    _exigir_editable(inscripcion)
    persona = get_persona(inscripcion, persona_id)
    # Se valida acá y no en la ruta porque las reglas dependen del tipo de la
    # persona (solo el jugador lleva camiseta), que recién se conoce ahora.
    data = inscripcion_schema.validate_persona(
        payload,
        tipo_actual=_valor(persona.tipo),
        documento_actual=(_valor(persona.tipo_documento), persona.numero_documento),
    )
    _validar_unicos(inscripcion, data, persona=persona)
    for campo, valor in data.items():
        setattr(persona, campo, valor)
    _commit_con_unicos()
    return persona.to_dict()


def eliminar_persona(actor, inscripcion_id, persona_id):
    inscripcion = get_inscripcion(actor, inscripcion_id)
    _exigir_editable(inscripcion)
    persona = get_persona(inscripcion, persona_id)
    claves = [getattr(persona, col) for col in COLUMNA_FOTO.values()]
    inscripcion.personas.remove(persona)
    db.session.commit()
    almacen_mod.borrar_sin_fallar(claves)


# --- Fotos --------------------------------------------------------------------


def subir_foto(actor, inscripcion_id, persona_id, tipo, contenido):
    inscripcion = get_inscripcion(actor, inscripcion_id)
    _exigir_editable(inscripcion)
    persona = get_persona(inscripcion, persona_id)
    jpeg = procesar_foto(contenido, tipo)

    # Clave nueva en cada subida (nunca se sobrescribe): si algo falla a mitad
    # de camino, la persona sigue apuntando a la foto anterior, que existe.
    clave = f"{inscripcion.id}/{uuid.uuid4().hex}.jpg"
    almacen_mod.almacen().guardar(clave, jpeg, "image/jpeg")

    columna = COLUMNA_FOTO[tipo]
    anterior = getattr(persona, columna)
    setattr(persona, columna, clave)
    db.session.commit()
    almacen_mod.borrar_sin_fallar([anterior])
    return persona.to_dict()


def leer_foto(actor, inscripcion_id, persona_id, tipo):
    inscripcion = get_inscripcion(actor, inscripcion_id)
    persona = get_persona(inscripcion, persona_id)
    clave = getattr(persona, COLUMNA_FOTO[tipo])
    if not clave:
        raise NotFoundError("Esta persona todavía no tiene esa foto")
    return almacen_mod.almacen().leer(clave)

