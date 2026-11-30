"""Inscripción de equipos por parte de los entrenadores.

Todo lo de acá es PRIVADO: documentos, fechas de nacimiento y fotos de
menores. Nada de estas tablas pasa por las rutas públicas; al aprobar una
inscripción (fase D) se crean un `Equipo` y sus `Jugador` normales, que son lo
único que ve el público.
"""

import enum
from datetime import date, datetime, timezone

from app.extensions import db
from app.models.equipo import CategoriaEnum


def _ahora():
    return datetime.now(timezone.utc)


def _valor(enum_o_str):
    return enum_o_str.value if hasattr(enum_o_str, "value") else enum_o_str


class EstadoInscripcionEnum(str, enum.Enum):
    BORRADOR = "BORRADOR"      # el entrenador la está armando («Sin enviar»)
    ENVIADA = "ENVIADA"        # esperando revisión del organizador
    OBSERVADA = "OBSERVADA"    # el organizador pidió corregir algo
    APROBADA = "APROBADA"      # ya es un equipo del torneo


class TipoPersonaEnum(str, enum.Enum):
    JUGADOR = "JUGADOR"
    ENTRENADOR = "ENTRENADOR"
    ASISTENTE = "ASISTENTE"


class TipoDocumentoEnum(str, enum.Enum):
    """Viene gente de otros países: no solo documentos colombianos."""

    TI = "TI"                  # tarjeta de identidad
    CC = "CC"                  # cédula de ciudadanía
    RC = "RC"                  # registro civil
    CE = "CE"                  # cédula de extranjería
    PASAPORTE = "PASAPORTE"
    OTRO = "OTRO"


# Documentos de dos caras: se pide también la foto de atrás.
DOCUMENTOS_CON_REVERSO = ("TI", "CC", "CE")


class ConfigInscripcion(db.Model):
    """Una sola fila (id=1): si se puede inscribir y con qué código.

    Vive en la base y no en variables de entorno para que el admin abra,
    cierre o cambie el código desde el panel, sin redesplegar.
    """

    __tablename__ = "config_inscripcion"

    id = db.Column(db.Integer, primary_key=True)
    abiertas = db.Column(db.Boolean, nullable=False, default=False, server_default="0")
    codigo = db.Column(db.String(40), nullable=True)
    anio_edicion = db.Column(db.Integer, nullable=True)
    # Reglas de la inscripción, editables desde el panel (antes eran constantes
    # en el código). Los valores por defecto son los de siempre.
    min_jugadores = db.Column(db.Integer, nullable=False, default=7, server_default="7")
    max_jugadores = db.Column(db.Integer, nullable=False, default=16, server_default="16")
    max_asistentes = db.Column(db.Integer, nullable=False, default=2, server_default="2")
    max_inscripciones = db.Column(db.Integer, nullable=False, default=8, server_default="8")
    updated_at = db.Column(db.DateTime(timezone=True), default=_ahora, onupdate=_ahora)

    def reglas(self):
        return {
            "min_jugadores": self.min_jugadores,
            "max_jugadores": self.max_jugadores,
            "max_asistentes": self.max_asistentes,
            "max_inscripciones": self.max_inscripciones,
        }

    def to_dict(self, incluir_codigo=False):
        data = {
            "abiertas": bool(self.abiertas),
            "anio_edicion": self.anio_edicion,
            **self.reglas(),
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if incluir_codigo:
            data["codigo"] = self.codigo
        return data


class Inscripcion(db.Model):
    __tablename__ = "inscripciones"

    id = db.Column(db.Integer, primary_key=True)
    delegado_id = db.Column(
        db.Integer, db.ForeignKey("usuarios.id"), nullable=False, index=True
    )
    nombre_equipo = db.Column(db.String(100), nullable=False)
    categoria = db.Column(
        db.Enum(CategoriaEnum, native_enum=False, length=30), nullable=False
    )
    estado = db.Column(
        db.Enum(EstadoInscripcionEnum, native_enum=False, length=20),
        nullable=False,
        default=EstadoInscripcionEnum.BORRADOR,
    )
    # Lo que el organizador pide corregir (estado OBSERVADA).
    observacion = db.Column(db.Text, nullable=True)
    # Equipo creado al aprobar (fase D).
    equipo_id = db.Column(
        db.Integer, db.ForeignKey("equipos.id"), nullable=True, index=True
    )
    # Autorización de tratamiento de datos dada al enviar: el entrenador la da
    # como responsable del equipo, por los datos de todos sus integrantes.
    politica_version = db.Column(db.String(20), nullable=True)
    politica_aceptada_at = db.Column(db.DateTime(timezone=True), nullable=True)
    enviada_at = db.Column(db.DateTime(timezone=True), nullable=True)
    revisada_at = db.Column(db.DateTime(timezone=True), nullable=True)
    revisada_por = db.Column(db.String(80), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), default=_ahora)
    updated_at = db.Column(db.DateTime(timezone=True), default=_ahora, onupdate=_ahora)

    delegado = db.relationship("Usuario")
    personas = db.relationship(
        "InscripcionPersona",
        back_populates="inscripcion",
        cascade="all, delete-orphan",
        order_by="InscripcionPersona.id",
    )

    @property
    def editable(self):
        return _valor(self.estado) in (
            EstadoInscripcionEnum.BORRADOR.value,
            EstadoInscripcionEnum.OBSERVADA.value,
        )

    def personas_de(self, tipo):
        return [p for p in self.personas if _valor(p.tipo) == tipo]

    def faltantes(self):
        """Lo que impide enviar, en palabras del entrenador (vacío = lista)."""
        config = db.session.get(ConfigInscripcion, 1)
        minimo = config.min_jugadores if config else 7
        maximo = config.max_jugadores if config else 16

        faltan = []
        jugadores = self.personas_de(TipoPersonaEnum.JUGADOR.value)
        if len(jugadores) < minimo:
            faltan.append(f"Inscribe al menos {minimo} jugadores (llevas {len(jugadores)}).")
        if len(jugadores) > maximo:
            faltan.append(f"Máximo {maximo} jugadores.")
        if not self.personas_de(TipoPersonaEnum.ENTRENADOR.value):
            faltan.append("Faltan los datos del entrenador.")
        for p in self.personas:
            for motivo in p.faltantes():
                faltan.append(f"{p.nombre}: {motivo}")
        return faltan

    def to_dict(self, incluir_personas=True):
        jugadores = self.personas_de(TipoPersonaEnum.JUGADOR.value)
        data = {
            "id": self.id,
            "delegado_id": self.delegado_id,
            "delegado_nombre": self.delegado.nombre if self.delegado else None,
            # Para que la organización pueda escribirle o llamarlo.
            "delegado_correo": self.delegado.username if self.delegado else None,
            "delegado_telefono": self.delegado.telefono if self.delegado else None,
            "nombre_equipo": self.nombre_equipo,
            "categoria": _valor(self.categoria),
            "estado": _valor(self.estado),
            "editable": self.editable,
            "observacion": self.observacion,
            "equipo_id": self.equipo_id,
            "total_jugadores": len(jugadores),
            "total_asistentes": len(self.personas_de(TipoPersonaEnum.ASISTENTE.value)),
            "fotos_pendientes": sum(len(p.fotos_faltantes()) for p in self.personas),
            "faltantes": self.faltantes(),
            "politica_version": self.politica_version,
            "politica_aceptada_at": _iso(self.politica_aceptada_at),
            "enviada_at": _iso(self.enviada_at),
            "revisada_at": _iso(self.revisada_at),
            "revisada_por": self.revisada_por,
            "created_at": _iso(self.created_at),
            "updated_at": _iso(self.updated_at),
        }
        if incluir_personas:
            data["personas"] = [p.to_dict() for p in self.personas]
        return data


class InscripcionPersona(db.Model):
    """Jugador, entrenador o asistente de una inscripción."""

    __tablename__ = "inscripcion_personas"

    id = db.Column(db.Integer, primary_key=True)
    inscripcion_id = db.Column(
        db.Integer, db.ForeignKey("inscripciones.id"), nullable=False, index=True
    )
    tipo = db.Column(db.Enum(TipoPersonaEnum, native_enum=False, length=20), nullable=False)
    nombre = db.Column(db.String(150), nullable=False)
    numero_camiseta = db.Column(db.Integer, nullable=True)  # solo jugadores
    tipo_documento = db.Column(
        db.Enum(TipoDocumentoEnum, native_enum=False, length=20), nullable=False
    )
    # Normalizado (sin puntos ni espacios, en mayúscula) para comparar.
    numero_documento = db.Column(db.String(30), nullable=False)
    fecha_nacimiento = db.Column(db.Date, nullable=False)
    # Claves dentro del almacenamiento privado (nunca URLs públicas).
    foto_cara_key = db.Column(db.String(200), nullable=True)
    foto_documento_key = db.Column(db.String(200), nullable=True)
    # Reverso: en TI y cédula la fecha de nacimiento está atrás (2026-11-30).
    foto_reverso_key = db.Column(db.String(200), nullable=True)
    # Lo que el organizador marca en esta persona puntual (fase D).
    observacion = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), default=_ahora)
    updated_at = db.Column(db.DateTime(timezone=True), default=_ahora, onupdate=_ahora)

    inscripcion = db.relationship("Inscripcion", back_populates="personas")

    __table_args__ = (
        # NULL no choca con NULL: los no-jugadores (sin camiseta) no se pisan.
        db.UniqueConstraint(
            "inscripcion_id", "numero_camiseta", name="uq_inscripcion_camiseta"
        ),
        db.UniqueConstraint(
            "inscripcion_id",
            "tipo_documento",
            "numero_documento",
            name="uq_inscripcion_documento",
        ),
        db.CheckConstraint(
            "numero_camiseta IS NULL OR numero_camiseta > 0",
            name="ck_inscripcion_camiseta_positiva",
        ),
    )

    def fotos_faltantes(self):
        faltan = []
        if not self.foto_cara_key:
            faltan.append("cara")
        if not self.foto_documento_key:
            faltan.append("documento")
        if self.pide_reverso and not self.foto_reverso_key:
            faltan.append("reverso")
        return faltan

    @property
    def pide_reverso(self):
        """TI, cédula y cédula de extranjería tienen datos atrás (la fecha de
        nacimiento de la TI). Registro civil, pasaporte y otros: una sola foto."""
        tipo = getattr(self.tipo_documento, "value", self.tipo_documento)
        return tipo in DOCUMENTOS_CON_REVERSO

    def faltantes(self):
        nombres = {
            "cara": "falta la foto de la cara",
            "documento": "falta la foto del documento",
            "reverso": "falta la foto de atrás del documento",
        }
        return [nombres[f] for f in self.fotos_faltantes()]

    def edad(self, hoy=None):
        hoy = hoy or date.today()
        n = self.fecha_nacimiento
        return hoy.year - n.year - ((hoy.month, hoy.day) < (n.month, n.day))

    def to_dict(self):
        return {
            "id": self.id,
            "inscripcion_id": self.inscripcion_id,
            "tipo": _valor(self.tipo),
            "nombre": self.nombre,
            "numero_camiseta": self.numero_camiseta,
            "tipo_documento": _valor(self.tipo_documento),
            "numero_documento": self.numero_documento,
            "fecha_nacimiento": self.fecha_nacimiento.isoformat(),
            "edad": self.edad(),
            "tiene_foto_cara": bool(self.foto_cara_key),
            "tiene_foto_documento": bool(self.foto_documento_key),
            "tiene_foto_reverso": bool(self.foto_reverso_key),
            "pide_reverso": self.pide_reverso,
            "observacion": self.observacion,
            "created_at": _iso(self.created_at),
            "updated_at": _iso(self.updated_at),
        }


def _iso(valor):
    return valor.isoformat() if valor else None
