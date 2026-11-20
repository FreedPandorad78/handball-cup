import enum
from datetime import datetime, timezone

from werkzeug.security import check_password_hash, generate_password_hash

from app.extensions import db


class RolUsuarioEnum(str, enum.Enum):
    """Roles de las cuentas que crea el ADMIN desde el panel.

    El ADMIN (variables de entorno) y el PLANILLERO (tabla `planilleros`) no
    están acá: tienen su propio origen y no se tocaron para no romper nada.
    """

    ORGANIZADOR = "ORGANIZADOR"    # gestiona el torneo (todo menos cuentas)
    DELEGADO = "DELEGADO"          # entrenador: inscribe sus equipos
    ESTADISTICAS = "ESTADISTICAS"  # baja actas y estadísticas


class Usuario(db.Model):
    __tablename__ = "usuarios"

    id = db.Column(db.Integer, primary_key=True)
    nombre = db.Column(db.String(150), nullable=False)
    username = db.Column(db.String(80), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    rol = db.Column(
        db.Enum(RolUsuarioEnum, native_enum=False, length=20), nullable=False
    )
    activo = db.Column(db.Boolean, nullable=False, default=True, server_default="1")
    created_at = db.Column(
        db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    updated_at = db.Column(
        db.DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    def set_password(self, password):
        # Mismo método que Planillero (ver su comentario).
        self.password_hash = generate_password_hash(password, method="pbkdf2:sha256")

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

    def to_dict(self):
        # Nunca exponer el hash.
        return {
            "id": self.id,
            "nombre": self.nombre,
            "username": self.username,
            "rol": self.rol.value if hasattr(self.rol, "value") else self.rol,
            "activo": self.activo,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
