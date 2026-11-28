from datetime import datetime, timezone
from app.extensions import db

# Relación N:N partido <-> árbitro (2 árbitros por partido).
partido_arbitros = db.Table(
    "partido_arbitros",
    db.Column(
        "partido_id", db.Integer, db.ForeignKey("partidos.id"), primary_key=True
    ),
    db.Column(
        "arbitro_id", db.Integer, db.ForeignKey("arbitros.id"), primary_key=True
    ),
)


class Arbitro(db.Model):
    __tablename__ = "arbitros"

    id = db.Column(db.Integer, primary_key=True)
    nombre = db.Column(db.String(150), nullable=False, unique=True)
    # Inactivo = ya no se ofrece para partidos nuevos, pero sigue en las actas
    # donde pitó (por eso no se borra si tiene partidos).
    activo = db.Column(db.Boolean, nullable=False, default=True, server_default="1")
    created_at = db.Column(
        db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    def to_dict(self):
        return {"id": self.id, "nombre": self.nombre, "activo": bool(self.activo)}
