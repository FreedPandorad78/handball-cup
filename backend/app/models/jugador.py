from datetime import datetime, timezone
from app.extensions import db


class Jugador(db.Model):
    __tablename__ = "jugadores"

    id = db.Column(db.Integer, primary_key=True)
    nombre = db.Column(db.String(150), nullable=False)
    numero_camiseta = db.Column(db.Integer, nullable=False)
    foto_url = db.Column(db.String(500))
    equipo_id = db.Column(
        db.Integer, db.ForeignKey("equipos.id"), nullable=False, index=True
    )
    # Ver Equipo.origen: NULL = real, "seed_demo" = generado para la demo.
    origen = db.Column(db.String(20), nullable=True, index=True)
    created_at = db.Column(
        db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    updated_at = db.Column(
        db.DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    equipo = db.relationship("Equipo", back_populates="jugadores")
    eventos = db.relationship("Evento", back_populates="jugador", lazy="dynamic")

    __table_args__ = (
        db.CheckConstraint("numero_camiseta > 0", name="ck_jugador_numero_positivo"),
        db.UniqueConstraint(
            "equipo_id", "numero_camiseta", name="uq_jugador_equipo_camiseta"
        ),
    )

    def to_dict(self):
        return {
            "id": self.id,
            "nombre": self.nombre,
            "numero_camiseta": self.numero_camiseta,
            "foto_url": self.foto_url,
            "equipo_id": self.equipo_id,
            "origen": self.origen,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
