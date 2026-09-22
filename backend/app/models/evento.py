import enum
from datetime import datetime, timezone
from app.extensions import db


class TipoEventoEnum(str, enum.Enum):
    GOL = "GOL"
    TARJETA_AMARILLA = "TARJETA_AMARILLA"  # amonestación
    EXCLUSION_2MIN = "EXCLUSION_2MIN"  # exclusión de 2 minutos
    TARJETA_ROJA = "TARJETA_ROJA"  # descalificación


class Evento(db.Model):
    __tablename__ = "eventos"

    id = db.Column(db.Integer, primary_key=True)
    partido_id = db.Column(
        db.Integer, db.ForeignKey("partidos.id"), nullable=False, index=True
    )
    jugador_id = db.Column(
        db.Integer, db.ForeignKey("jugadores.id"), nullable=True, index=True
    )
    equipo_id = db.Column(
        db.Integer, db.ForeignKey("equipos.id"), nullable=False, index=True
    )
    tipo = db.Column(
        db.Enum(TipoEventoEnum, native_enum=False, length=20), nullable=False
    )
    minuto = db.Column(db.Integer, nullable=False)
    # Tiempo del acta (PRIMER_TIEMPO / SEGUNDO_TIEMPO); se autocompleta.
    tiempo = db.Column(db.String(20), nullable=True)
    # Orden consecutivo del gol dentro del equipo en el partido (solo goles).
    orden_en_equipo = db.Column(db.Integer, nullable=True)
    # Clave de idempotencia generada en el celular del planillero. Un reintento
    # (mala señal en cancha, doble toque) reenvía la misma clave y el backend
    # devuelve el evento ya guardado en vez de duplicar el gol.
    client_event_id = db.Column(db.String(64), nullable=True)
    created_at = db.Column(
        db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    # --- Rastro de auditoría -------------------------------------------------
    # Quién anotó esto. Se guarda el NOMBRE DE USUARIO tal como era en ese
    # momento, no una clave foránea a planilleros: un registro de auditoría
    # tiene que sobrevivir a que después borren o renombren a esa persona. Por
    # eso tampoco hay FK — si el planillero desaparece, el acta debe seguir
    # diciendo quién la llenó.
    # El ADMIN vive en variables de entorno y no tiene fila en la base, así que
    # el usuario es lo único que identifica a ambos roles por igual.
    registrado_por = db.Column(db.String(80), nullable=True)
    registrado_por_rol = db.Column(db.String(20), nullable=True)

    # --- Borrado lógico ------------------------------------------------------
    # Antes el borrado era físico: un gol eliminado desaparecía sin dejar
    # rastro. Si al terminar el torneo un equipo impugnaba el resultado, no
    # había forma de saber qué se había borrado, ni quién. Ahora el evento se
    # marca y deja de contar para marcador, estadísticas y disciplina, pero la
    # fila queda.
    eliminado_en = db.Column(db.DateTime(timezone=True), nullable=True, index=True)
    eliminado_por = db.Column(db.String(80), nullable=True)
    eliminado_por_rol = db.Column(db.String(20), nullable=True)

    partido = db.relationship("Partido", back_populates="eventos")
    jugador = db.relationship("Jugador", back_populates="eventos")
    equipo = db.relationship("Equipo")

    __table_args__ = (
        db.CheckConstraint("minuto >= 0", name="ck_evento_minuto_no_negativo"),
        db.UniqueConstraint(
            "partido_id", "client_event_id", name="uq_evento_client_event_id"
        ),
    )

    @property
    def eliminado(self):
        return self.eliminado_en is not None

    @classmethod
    def vigentes(cls):
        """Consulta base que EXCLUYE los eventos borrados.

        Todo lo que cuente para el acta —marcador, goleadores, disciplina—
        tiene que partir de acá. Se usa un helper y no un filtro suelto en cada
        consulta justamente porque olvidarse de uno solo hace reaparecer un gol
        eliminado en la tabla de posiciones, y eso no da error: da un resultado
        equivocado.
        """
        return cls.query.filter(cls.eliminado_en.is_(None))

    def to_dict(self, auditoria=False):
        """Serializa el evento.

        `auditoria` agrega quién lo registró y quién lo eliminó. Va apagado por
        defecto a propósito: GET /eventos es PÚBLICO para los partidos
        finalizados, y ahí el nombre de usuario del planillero no tiene nada
        que hacer —es la mitad de unas credenciales—. Solo lo piden las vistas
        del staff.
        """
        base = {
            "id": self.id,
            "partido_id": self.partido_id,
            "jugador_id": self.jugador_id,
            "equipo_id": self.equipo_id,
            "tipo": self.tipo.value,
            "minuto": self.minuto,
            "tiempo": self.tiempo,
            "orden_en_equipo": self.orden_en_equipo,
            "client_event_id": self.client_event_id,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
        if not auditoria:
            return base
        return {
            **base,
            "registrado_por": self.registrado_por,
            "registrado_por_rol": self.registrado_por_rol,
            "eliminado": self.eliminado,
            "eliminado_en": (
                self.eliminado_en.isoformat() if self.eliminado_en else None
            ),
            "eliminado_por": self.eliminado_por,
            "eliminado_por_rol": self.eliminado_por_rol,
        }
