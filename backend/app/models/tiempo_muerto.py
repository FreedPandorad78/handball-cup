from datetime import datetime, timezone
from app.extensions import db


class TiempoMuerto(db.Model):
    __tablename__ = "tiempos_muertos"

    id = db.Column(db.Integer, primary_key=True)
    partido_id = db.Column(
        db.Integer, db.ForeignKey("partidos.id"), nullable=False, index=True
    )
    equipo_id = db.Column(
        db.Integer, db.ForeignKey("equipos.id"), nullable=False, index=True
    )
    numero = db.Column(db.Integer, nullable=False)  # 1..3 por equipo
    minuto = db.Column(db.Integer, nullable=False)
    # Ver Evento.client_event_id: idempotencia para los reintentos en cancha.
    client_event_id = db.Column(db.String(64), nullable=True)
    created_at = db.Column(
        db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    partido = db.relationship("Partido", back_populates="tiempos_muertos")
    equipo = db.relationship("Equipo")

    __table_args__ = (
        db.CheckConstraint(
            "numero >= 1 AND numero <= 3", name="ck_tm_numero_rango"
        ),
        db.CheckConstraint("minuto >= 0", name="ck_tm_minuto_no_negativo"),
        db.UniqueConstraint(
            "partido_id", "client_event_id", name="uq_tm_client_event_id"
        ),
    )

    def to_dict(self):
        return {
            "id": self.id,
            "partido_id": self.partido_id,
            "equipo_id": self.equipo_id,
            "numero": self.numero,
            "minuto": self.minuto,
            "client_event_id": self.client_event_id,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
