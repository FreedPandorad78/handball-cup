"""Inscripción de equipos: registro del entrenador, equipos, personas y fotos.

Quién ve qué:
  - El DELEGADO (entrenador) solo ve y toca SUS inscripciones. Las ajenas le
    responden 404, no 403: así ni siquiera confirma que existen.
  - La gestión (ADMIN, ORGANIZADOR) ve todas y puede corregirlas (plan B para
    el entrenador que no se las arregla con el celular).

Cuándo se puede editar: el entrenador, solo en BORRADOR («Sin enviar») u
OBSERVADA («Hay que corregir algo»); una vez ENVIADA le queda congelada hasta
que la revisen. La gestión además puede corregir una ENVIADA durante la
revisión (un error de tipeo no amerita devolvérsela). APROBADA no la toca nadie:
desde ahí manda el `Equipo` que se creó.

Revisión (fase D): la gestión APRUEBA una ENVIADA (se crean el `Equipo` y sus
`Jugador`, lo único público) u OBSERVA (vuelve al entrenador con lo que debe
corregir, en general y por persona).
"""

import hmac
import unicodedata
import uuid
from datetime import datetime, timezone

from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import (
    ConfigInscripcion,
    Equipo,
    EstadoInscripcionEnum,
    Inscripcion,
    InscripcionPersona,
    Jugador,
    Partido,
    RolUsuarioEnum,
    TipoPersonaEnum,
    Usuario,
)
from app.schemas import inscripcion_schema
from app.services import almacen as almacen_mod
from app.services.imagenes import procesar_foto
from app.services.usuario_service import validar_username_libre
from app.utils.constants import VERSION_POLITICA_PRIVACIDAD
from app.utils.errors import APIError, ConflictError, NotFoundError, ValidationError

def _tope(tipo):
    """Cuántas personas de ese tipo caben en un equipo: según la configuración
    del panel (antes eran constantes); el entrenador siempre es uno."""
    if tipo == TipoPersonaEnum.ENTRENADOR.value:
        return 1
    config = get_config()
    return config.max_jugadores if tipo == TipoPersonaEnum.JUGADOR.value else config.max_asistentes
NOMBRE_TIPO = {
    TipoPersonaEnum.JUGADOR.value: "jugadores",
    TipoPersonaEnum.ENTRENADOR.value: "entrenador",
    TipoPersonaEnum.ASISTENTE.value: "asistentes técnicos",
}
COLUMNA_FOTO = {"cara": "foto_cara_key", "documento": "foto_documento_key", "reverso": "foto_reverso_key"}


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
    return {"abiertas": inscripciones_abiertas(), "anio_edicion": config.anio_edicion, **config.reglas()}


def actualizar_config(data):
    config = get_config()
    for campo in ("abiertas", "codigo", "anio_edicion", *config.reglas().keys()):
        if campo in data:
            setattr(config, campo, data[campo])
    if config.min_jugadores > config.max_jugadores:
        db.session.rollback()
        raise ValidationError(
            details={"min_jugadores": "El mínimo de jugadores no puede ser mayor que el máximo."}
        )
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


def crear_entrenador_por_gestion(data):
    """Plan B: la gestión crea la cuenta de un entrenador (solo DELEGADO, nunca
    otro rol). Funciona aunque las inscripciones estén cerradas. La política
    de datos la acepta el entrenador al enviar la inscripción."""
    try:
        validar_username_libre(data["correo"])
    except ConflictError:
        raise ConflictError("Ya hay una cuenta con ese correo. Búscala en la lista de entrenadores.")
    usuario = Usuario(
        nombre=data["nombre"],
        username=data["correo"],
        rol=RolUsuarioEnum.DELEGADO,
        telefono=data["telefono"],
        activo=True,
    )
    usuario.set_password(data["password"])
    db.session.add(usuario)
    db.session.commit()
    return next(e for e in listar_entrenadores() if e["id"] == usuario.id)


def cambiar_clave_entrenador(usuario_id, password):
    """La gestión le pone clave nueva a un entrenador (olvidó la suya). Solo
    DELEGADO: otra cuenta da 404, como si no existiera. Igual que cuando la
    cambia el admin: la clave vieja deja de servir para entrar."""
    from app.services.usuario_service import update_usuario
    from app.utils.constants import MIN_PASSWORD_PLANILLERO

    usuario = db.session.get(Usuario, usuario_id)
    if usuario is None or _valor(usuario.rol) != RolUsuarioEnum.DELEGADO.value:
        raise NotFoundError("Entrenador no encontrado")
    if not isinstance(password, str) or len(password) < MIN_PASSWORD_PLANILLERO:
        raise ValidationError(
            details={"password": f"La contraseña debe tener al menos {MIN_PASSWORD_PLANILLERO} caracteres."}
        )
    update_usuario(usuario.id, {"password": password})
    return next(e for e in listar_entrenadores() if e["id"] == usuario.id)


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


def _exigir_editable(inscripcion, actor=None):
    """`actor` de la gestión: también puede corregir una ENVIADA (en revisión)."""
    estado = _valor(inscripcion.estado)
    if actor and actor["gestion"] and estado == EstadoInscripcionEnum.ENVIADA.value:
        return
    if not inscripcion.editable:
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
    datos = [i.to_dict(incluir_personas=False) for i in filas]
    if actor["gestion"]:
        repetidos = _documentos_repetidos()
        for fila, inscripcion in zip(datos, filas):
            fila["alertas"] = sum(
                1 for p in inscripcion.personas if p.numero_documento in repetidos
            )
    return datos


def detalle(actor, inscripcion_id):
    """La inscripción completa; a la gestión, con las alertas de revisión."""
    inscripcion = get_inscripcion(actor, inscripcion_id)
    data = inscripcion.to_dict()
    if actor["gestion"]:
        data["alertas"] = alertas(inscripcion)
    return data


# --- Alertas de revisión ----------------------------------------------------------


def _documentos_repetidos():
    """Números de documento que aparecen en más de una inscripción.

    Se compara solo el número (ya normalizado), no el tipo: el mismo niño puede
    estar con TI en un equipo y con RC en otro por error.
    """
    filas = (
        db.session.query(InscripcionPersona.numero_documento, InscripcionPersona.inscripcion_id)
        .distinct()
        .all()
    )
    vistos = {}
    for numero, inscripcion_id in filas:
        vistos.setdefault(numero, set()).add(inscripcion_id)
    return {numero for numero, ids in vistos.items() if len(ids) > 1}


def _categoria_legible(categoria):
    return _valor(categoria).replace("_", " ").capitalize()


def alertas(inscripcion):
    """Lo que el organizador debería mirar dos veces antes de aprobar.

    No bloquean: puede haber una explicación (p. ej. el entrenador que dirige
    dos equipos). Hoy: documentos que también están en otra inscripción.
    """
    numeros = {p.numero_documento for p in inscripcion.personas}
    if not numeros:
        return []
    otras = (
        InscripcionPersona.query.join(Inscripcion)
        .filter(
            InscripcionPersona.numero_documento.in_(numeros),
            InscripcionPersona.inscripcion_id != inscripcion.id,
        )
        .order_by(Inscripcion.nombre_equipo, InscripcionPersona.id)
        .all()
    )
    resultado = []
    for persona in inscripcion.personas:
        for otra in otras:
            if otra.numero_documento != persona.numero_documento:
                continue
            equipo = otra.inscripcion
            resultado.append(
                {
                    "persona_id": persona.id,
                    "tipo": "DOCUMENTO_REPETIDO",
                    "otra_inscripcion_id": equipo.id,
                    "mensaje": (
                        f"{persona.nombre}: el documento {persona.numero_documento} también está en "
                        f"«{equipo.nombre_equipo}» ({_categoria_legible(equipo.categoria)}), "
                        f"a nombre de {otra.nombre}."
                    ),
                }
            )
    return resultado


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


def listar_entrenadores():
    """Cuentas de entrenador, para que la gestión inscriba a nombre de uno."""
    cuentas = (
        Usuario.query.filter(Usuario.rol == RolUsuarioEnum.DELEGADO)
        .order_by(Usuario.nombre)
        .all()
    )
    cuantas = dict(
        db.session.query(Inscripcion.delegado_id, db.func.count(Inscripcion.id))
        .group_by(Inscripcion.delegado_id)
        .all()
    )
    return [
        {
            "id": u.id,
            "nombre": u.nombre,
            "correo": u.username,
            "telefono": u.telefono,
            "activo": u.activo,
            "total_inscripciones": cuantas.get(u.id, 0),
        }
        for u in cuentas
    ]


def _entrenador_para(delegado_id):
    if isinstance(delegado_id, bool) or not isinstance(delegado_id, int):
        raise ValidationError(details={"delegado_id": "Elige el entrenador del equipo."})
    usuario = db.session.get(Usuario, delegado_id)
    if usuario is None or _valor(usuario.rol) != RolUsuarioEnum.DELEGADO.value:
        raise ValidationError(details={"delegado_id": "Esa cuenta no es de un entrenador."})
    if not usuario.activo:
        raise ValidationError(details={"delegado_id": "La cuenta de ese entrenador está desactivada."})
    return usuario


def crear(actor, data, delegado_id=None):
    """Abre una inscripción nueva en BORRADOR.

    El entrenador la abre para sí mismo, con las inscripciones abiertas y
    hasta el tope de equipos. La gestión la abre a nombre de un entrenador
    (`delegado_id`) aunque estén cerradas: es el plan B para quien no se las
    arregla solo, o para el que llegó tarde con permiso de la organización.
    """
    if actor["gestion"]:
        dueno_id = _entrenador_para(delegado_id).id
    else:
        if not inscripciones_abiertas():
            raise InscripcionesCerradas()
        dueno_id = actor["usuario_id"]
        cuantas = Inscripcion.query.filter_by(delegado_id=dueno_id).count()
        tope = get_config().max_inscripciones
        if cuantas >= tope:
            raise ConflictError(
                f"Una cuenta puede inscribir hasta {tope} equipos. "
                "Si necesitas más, escríbele a la organización."
            )
    _validar_nombre_libre(data["nombre_equipo"], data["categoria"])
    inscripcion = Inscripcion(
        delegado_id=dueno_id,
        nombre_equipo=data["nombre_equipo"],
        categoria=data["categoria"],
        estado=EstadoInscripcionEnum.BORRADOR,
    )
    db.session.add(inscripcion)
    db.session.commit()
    return inscripcion.to_dict()


def actualizar(actor, inscripcion_id, data):
    inscripcion = get_inscripcion(actor, inscripcion_id)
    _exigir_editable(inscripcion, actor)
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
    # corrección que pidió la organización, no una inscripción nueva. La
    # gestión, que es la que decide las fechas, también puede enviar cerradas.
    es_correccion = _valor(inscripcion.estado) == EstadoInscripcionEnum.OBSERVADA.value
    if not es_correccion and not actor["gestion"] and not inscripciones_abiertas():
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
    tope = _tope(tipo)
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
    _exigir_editable(inscripcion, actor)
    _validar_cupo(inscripcion, data["tipo"])
    _validar_unicos(inscripcion, data)
    persona = InscripcionPersona(inscripcion=inscripcion, **data)
    db.session.add(persona)
    _commit_con_unicos()
    return persona.to_dict()


def actualizar_persona(actor, inscripcion_id, persona_id, payload):
    inscripcion = get_inscripcion(actor, inscripcion_id)
    _exigir_editable(inscripcion, actor)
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
    _exigir_editable(inscripcion, actor)
    persona = get_persona(inscripcion, persona_id)
    claves = [getattr(persona, col) for col in COLUMNA_FOTO.values()]
    inscripcion.personas.remove(persona)
    db.session.commit()
    almacen_mod.borrar_sin_fallar(claves)


# --- Fotos --------------------------------------------------------------------


def subir_foto(actor, inscripcion_id, persona_id, tipo, contenido):
    inscripcion = get_inscripcion(actor, inscripcion_id)
    _exigir_editable(inscripcion, actor)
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



# --- Revisión (gestión) -------------------------------------------------------------


def _exigir_enviada(inscripcion, accion):
    if _valor(inscripcion.estado) != EstadoInscripcionEnum.ENVIADA.value:
        textos = {
            EstadoInscripcionEnum.BORRADOR.value: "el entrenador todavía no la ha enviado",
            EstadoInscripcionEnum.OBSERVADA.value: "está esperando que el entrenador la corrija",
            EstadoInscripcionEnum.APROBADA.value: "ya fue aprobada",
        }
        raise ConflictError(
            f"No se puede {accion}: {textos.get(_valor(inscripcion.estado), 'no está en revisión')}."
        )


def _marcar_revisada(inscripcion, revisor):
    inscripcion.revisada_at = _ahora()
    inscripcion.revisada_por = (revisor or "")[:80] or None


def observar(actor, inscripcion_id, data, revisor):
    """Devuelve la inscripción al entrenador con lo que debe corregir.

    Las observaciones por persona reemplazan las de la revisión anterior: lo
    que ya no se marca, ya quedó bien.
    """
    inscripcion = get_inscripcion(actor, inscripcion_id, bloquear=True)
    _exigir_enviada(inscripcion, "pedir correcciones")
    ids = {p.id for p in inscripcion.personas}
    ajenas = set(data["personas"]) - ids
    if ajenas:
        raise ValidationError(details={"personas": "Hay personas que no son de esta inscripción."})
    for persona in inscripcion.personas:
        persona.observacion = data["personas"].get(persona.id)
    inscripcion.observacion = data["observacion"]
    inscripcion.estado = EstadoInscripcionEnum.OBSERVADA
    _marcar_revisada(inscripcion, revisor)
    db.session.commit()
    return detalle(actor, inscripcion.id)


def _equipo_existente(nombre, categoria):
    """Un equipo real (no demo) con ese nombre en la categoría, si ya existe:
    por ejemplo, cargado antes por Excel o a mano."""
    clave = _normalizar(nombre)
    candidatos = Equipo.query.filter(
        Equipo.categoria == categoria, Equipo.origen.is_(None)
    ).all()
    return next((e for e in candidatos if _normalizar(e.nombre) == clave), None)


def aprobar(actor, inscripcion_id, data, revisor):
    """Pasa la inscripción al torneo: crea el `Equipo` y sus `Jugador`.

    Solo pasan el nombre y la camiseta (lo público). Documentos, fechas y fotos
    se quedan en la inscripción, que sigue siendo privada.
    """
    inscripcion = get_inscripcion(actor, inscripcion_id, bloquear=True)
    _exigir_enviada(inscripcion, "aprobar")
    faltan = inscripcion.faltantes()
    if faltan:
        raise ValidationError(
            message="Todavía falta información: pídele al entrenador que la complete.",
            details={"faltantes": faltan},
        )
    if _equipo_existente(inscripcion.nombre_equipo, inscripcion.categoria):
        raise ConflictError(
            f"Ya hay un equipo «{inscripcion.nombre_equipo}» en esa categoría del torneo "
            "(quizás se cargó antes por Excel o a mano). Cambia el nombre de la inscripción "
            "o el del equipo que ya existe, y vuelve a aprobar."
        )

    equipo = Equipo(
        nombre=inscripcion.nombre_equipo,
        categoria=_valor(inscripcion.categoria),
        grupo=data["grupo"],
        anio_edicion=get_config().anio_edicion,
    )
    db.session.add(equipo)
    for persona in inscripcion.personas_de(TipoPersonaEnum.JUGADOR.value):
        db.session.add(
            Jugador(nombre=persona.nombre, numero_camiseta=persona.numero_camiseta, equipo=equipo)
        )
    db.session.flush()

    inscripcion.equipo_id = equipo.id
    inscripcion.estado = EstadoInscripcionEnum.APROBADA
    inscripcion.observacion = None
    for persona in inscripcion.personas:
        persona.observacion = None
    _marcar_revisada(inscripcion, revisor)
    db.session.commit()
    return detalle(actor, inscripcion.id)


# --- Números de camiseta del equipo aprobado -------------------------------------
#
# En balonmano el número no es fijo: al inscribir es opcional y, ya aprobado el
# equipo, el entrenador (o la gestión) los pone o los cambia entre partidos.


def _equipo_de(inscripcion):
    if _valor(inscripcion.estado) != EstadoInscripcionEnum.APROBADA.value or not inscripcion.equipo_id:
        raise ConflictError("Los números se manejan aquí cuando la inscripción ya está aprobada.")
    equipo = db.session.get(Equipo, inscripcion.equipo_id)
    if equipo is None:
        raise NotFoundError("El equipo ya no está en el torneo.")
    return equipo


def _jugando_ahora(equipo_id):
    from app.models.partido import EstadoPartidoEnum

    return (
        Partido.query.filter(
            db.or_(Partido.equipo_local_id == equipo_id, Partido.equipo_visitante_id == equipo_id),
            Partido.estado == EstadoPartidoEnum.EN_CURSO,
        ).first()
        is not None
    )


def camisetas(actor, inscripcion_id):
    inscripcion = get_inscripcion(actor, inscripcion_id)
    equipo = _equipo_de(inscripcion)
    jugadores = (
        Jugador.query.filter_by(equipo_id=equipo.id).order_by(*Jugador.orden_por_camiseta()).all()
    )
    return {
        "equipo_id": equipo.id,
        "jugando_ahora": _jugando_ahora(equipo.id),
        "jugadores": [
            {"id": j.id, "nombre": j.nombre, "numero_camiseta": j.numero_camiseta} for j in jugadores
        ],
    }


def actualizar_camisetas(actor, inscripcion_id, cambios):
    inscripcion = get_inscripcion(actor, inscripcion_id, bloquear=True)
    equipo = _equipo_de(inscripcion)
    if _jugando_ahora(equipo.id):
        raise ConflictError(
            "El equipo está jugando un partido ahora. Cambia los números cuando termine."
        )
    jugadores = {j.id: j for j in Jugador.query.filter_by(equipo_id=equipo.id).all()}
    if set(cambios) - set(jugadores):
        raise ValidationError(details={"jugadores": "Hay jugadores que no son de este equipo."})

    finales = {jid: cambios.get(jid, j.numero_camiseta) for jid, j in jugadores.items()}
    dueno = {}
    for jid, numero in finales.items():
        if numero is None:
            continue
        if numero in dueno:
            a, b = jugadores[dueno[numero]].nombre, jugadores[jid].nombre
            raise ConflictError(f"El número {numero} quedó repetido: {a} y {b}.")
        dueno[numero] = jid

    # En dos pasos para que se puedan intercambiar (7 ↔ 9) sin chocar con la
    # unicidad de la base, que se revisa fila por fila.
    cambiados = [j for jid, j in jugadores.items() if jid in cambios and cambios[jid] != j.numero_camiseta]
    for j in cambiados:
        j.numero_camiseta = None
    db.session.flush()
    for j in cambiados:
        j.numero_camiseta = cambios[j.id]
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ConflictError("Hay un número repetido en el equipo. Revisa los números.")
    return camisetas(actor, inscripcion_id)
