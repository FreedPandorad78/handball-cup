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

    partido = db.relationship("Partido", back_populates="eventos")
    jugador = db.relationship("Jugador", back_populates="eventos")
    equipo = db.relationship("Equipo")

    __table_args__ = (
        db.CheckConstraint("minuto >= 0", name="ck_evento_minuto_no_negativo"),
        db.UniqueConstraint(
            "partido_id", "client_event_id", name="uq_evento_client_event_id"
        ),
    )

    def to_dict(self):
        return {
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
