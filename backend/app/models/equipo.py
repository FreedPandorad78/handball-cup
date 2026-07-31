import enum
from datetime import datetime, timezone
from app.extensions import db


class CategoriaEnum(str, enum.Enum):
    CADETE_MASCULINO = "CADETE_MASCULINO"
    CADETE_FEMENINO = "CADETE_FEMENINO"
    INFANTIL_MASCULINO = "INFANTIL_MASCULINO"


class Equipo(db.Model):
    __tablename__ = "equipos"

    id = db.Column(db.Integer, primary_key=True)
    nombre = db.Column(db.String(100), nullable=False)
    logo_url = db.Column(db.String(500))
    categoria = db.Column(
        db.Enum(CategoriaEnum, native_enum=False, length=30), nullable=False
    )
    created_at = db.Column(
        db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    updated_at = db.Column(
        db.DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    jugadores = db.relationship("Jugador", back_populates="equipo", lazy="dynamic")
    partidos_local = db.relationship(
        "Partido",
        foreign_keys="Partido.equipo_local_id",
        back_populates="equipo_local",
        lazy="dynamic",
    )
    partidos_visitante = db.relationship(
        "Partido",
        foreign_keys="Partido.equipo_visitante_id",
        back_populates="equipo_visitante",
        lazy="dynamic",
    )

    def to_dict(self):
        return {
            "id": self.id,
            "nombre": self.nombre,
            "logo_url": self.logo_url,
            "categoria": self.categoria.value,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
