import enum
from datetime import datetime, timezone
from app.extensions import db
from app.models.equipo import CategoriaEnum


class EstadoPartidoEnum(str, enum.Enum):
    PROGRAMADO = "PROGRAMADO"
    EN_CURSO = "EN_CURSO"
    FINALIZADO = "FINALIZADO"


class Partido(db.Model):
    __tablename__ = "partidos"

    id = db.Column(db.Integer, primary_key=True)
    equipo_local_id = db.Column(db.Integer, db.ForeignKey("equipos.id"), nullable=False)
    equipo_visitante_id = db.Column(
        db.Integer, db.ForeignKey("equipos.id"), nullable=False
    )
    fecha = db.Column(db.Date, nullable=False)
    hora = db.Column(db.Time, nullable=False)
    cancha = db.Column(db.String(100))
    estado = db.Column(
        db.Enum(EstadoPartidoEnum, native_enum=False, length=20),
        nullable=False,
        default=EstadoPartidoEnum.PROGRAMADO,
    )
    goles_local = db.Column(db.Integer, nullable=False, default=0)
    goles_visitante = db.Column(db.Integer, nullable=False, default=0)
    categoria = db.Column(
        db.Enum(CategoriaEnum, native_enum=False, length=30), nullable=False
    )
    fase = db.Column(db.String(50))
    created_at = db.Column(
        db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    updated_at = db.Column(
        db.DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    equipo_local = db.relationship(
        "Equipo", foreign_keys=[equipo_local_id], back_populates="partidos_local"
    )
    equipo_visitante = db.relationship(
        "Equipo",
        foreign_keys=[equipo_visitante_id],
        back_populates="partidos_visitante",
    )
    eventos = db.relationship("Evento", back_populates="partido", lazy="dynamic")

    __table_args__ = (
        db.CheckConstraint(
            "equipo_local_id != equipo_visitante_id",
            name="ck_partido_equipos_distintos",
        ),
    )

    def to_dict(self):
        return {
            "id": self.id,
            "equipo_local_id": self.equipo_local_id,
            "equipo_visitante_id": self.equipo_visitante_id,
            "equipo_local": self.equipo_local.to_dict() if self.equipo_local else None,
            "equipo_visitante": (
                self.equipo_visitante.to_dict() if self.equipo_visitante else None
            ),
            "fecha": self.fecha.isoformat() if self.fecha else None,
            "hora": self.hora.strftime("%H:%M") if self.hora else None,
            "cancha": self.cancha,
            "estado": self.estado.value,
            "goles_local": self.goles_local,
            "goles_visitante": self.goles_visitante,
            "categoria": self.categoria.value,
            "fase": self.fase,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
