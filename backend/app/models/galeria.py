from datetime import datetime, timezone
from app.extensions import db
from app.models.equipo import CategoriaEnum


class GaleriaFoto(db.Model):
    __tablename__ = "galeria_fotos"

    id = db.Column(db.Integer, primary_key=True)
    anio = db.Column(db.Integer, nullable=False)
    titulo = db.Column(db.String(150), nullable=False)
    descripcion = db.Column(db.String(500), nullable=True)
    image_url = db.Column(db.String(500), nullable=False)
    # Categoría opcional (metadata). Reutiliza el enum del torneo.
    categoria = db.Column(
        db.Enum(CategoriaEnum, native_enum=False, length=30), nullable=True
    )
    created_at = db.Column(
        db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    __table_args__ = (
        db.CheckConstraint("anio >= 2000", name="ck_galeria_anio_valido"),
    )

    def to_dict(self):
        return {
            "id": self.id,
            "anio": self.anio,
            "titulo": self.titulo,
            "descripcion": self.descripcion,
            "image_url": self.image_url,
            "categoria": self.categoria.value if self.categoria else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
