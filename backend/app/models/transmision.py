from datetime import datetime, timezone

from app.extensions import db


class Transmision(db.Model):
    """Video o transmisión en vivo de YouTube que se muestra en el sitio."""

    __tablename__ = "transmisiones"

    id = db.Column(db.Integer, primary_key=True)
    titulo = db.Column(db.String(150), nullable=False)
    # Solo el código del video (las 11 letras de ?v=). El link completo se arma
    # al responder, así da igual qué formato de link pegó el admin.
    youtube_id = db.Column(db.String(11), nullable=False)
    en_vivo = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(
        db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    def to_dict(self):
        return {
            "id": self.id,
            "titulo": self.titulo,
            "youtube_id": self.youtube_id,
            "url": f"https://www.youtube.com/watch?v={self.youtube_id}",
            "en_vivo": self.en_vivo,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
