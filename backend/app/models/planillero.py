from datetime import datetime, timezone
from werkzeug.security import check_password_hash, generate_password_hash
from app.extensions import db


class Planillero(db.Model):
    __tablename__ = "planilleros"

    id = db.Column(db.Integer, primary_key=True)
    nombre = db.Column(db.String(150), nullable=False)
    username = db.Column(db.String(80), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    activo = db.Column(db.Boolean, nullable=False, default=True, server_default="1")
    created_at = db.Column(
        db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    def set_password(self, password):
        # pbkdf2:sha256 por compatibilidad (scrypt no siempre está en hashlib).
        self.password_hash = generate_password_hash(password, method="pbkdf2:sha256")

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

    def to_dict(self):
        # Nunca exponer el hash.
        return {
            "id": self.id,
            "nombre": self.nombre,
            "username": self.username,
            "activo": self.activo,
            "rol": "PLANILLERO",
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
