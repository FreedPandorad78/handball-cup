import enum
from datetime import datetime, timezone
from app.extensions import db


class TipoActividadEnum(str, enum.Enum):
    CEREMONIA = "CEREMONIA"
    REUNION_TECNICA = "REUNION_TECNICA"
    RECREATIVO = "RECREATIVO"
    PREMIACION = "PREMIACION"
    OTRO = "OTRO"


class ActividadAgenda(db.Model):
    __tablename__ = "actividades_agenda"

    id = db.Column(db.Integer, primary_key=True)
    titulo = db.Column(db.String(150), nullable=False)
    descripcion = db.Column(db.String(500), nullable=True)
    fecha = db.Column(db.Date, nullable=False)
    hora_inicio = db.Column(db.Time, nullable=False)
    hora_fin = db.Column(db.Time, nullable=True)
    tipo = db.Column(
        db.Enum(TipoActividadEnum, native_enum=False, length=20),
        nullable=False,
        default=TipoActividadEnum.OTRO,
    )
    ubicacion = db.Column(db.String(150), nullable=True)
    visible = db.Column(db.Boolean, nullable=False, default=True, server_default="1")
    created_at = db.Column(
        db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    def to_dict(self):
        return {
            "id": self.id,
            "titulo": self.titulo,
            "descripcion": self.descripcion,
            "fecha": self.fecha.isoformat() if self.fecha else None,
            "hora_inicio": self.hora_inicio.strftime("%H:%M")
            if self.hora_inicio
            else None,
            "hora_fin": self.hora_fin.strftime("%H:%M") if self.hora_fin else None,
            "tipo": self.tipo.value,
            "ubicacion": self.ubicacion,
            "visible": self.visible,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
