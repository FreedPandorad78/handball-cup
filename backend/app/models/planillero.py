import enum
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


class RolMesaEnum(str, enum.Enum):
    """Los dos puestos de la mesa de control de un partido de balonmano."""

    ANOTADOR = "ANOTADOR"          # diligencia el acta: goles y sanciones
    CRONOMETRISTA = "CRONOMETRISTA"  # reloj, tiempos muertos y exclusiones


class PartidoPlanillero(db.Model):
    """Asignación de un planillero a un partido con un puesto de mesa.

    Association object (y no una simple tabla N:N como `partido_arbitros`)
    porque la relación lleva dato propio: el rol. La restricción única sobre
    (partido_id, rol) es la que garantiza «un anotador y un cronometrista»,
    no dos personas haciendo lo mismo.
    """

    __tablename__ = "partido_planilleros"

    partido_id = db.Column(
        db.Integer, db.ForeignKey("partidos.id"), primary_key=True
    )
    planillero_id = db.Column(
        db.Integer, db.ForeignKey("planilleros.id"), primary_key=True, index=True
    )
    rol = db.Column(
        db.Enum(RolMesaEnum, native_enum=False, length=20), nullable=False
    )
    created_at = db.Column(
        db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    partido = db.relationship("Partido", back_populates="planilleros_asignados")
    planillero = db.relationship("Planillero", lazy="joined")

    __table_args__ = (
        db.UniqueConstraint("partido_id", "rol", name="uq_partido_rol_mesa"),
    )

    def to_dict(self):
        return {
            "planillero_id": self.planillero_id,
            "nombre": self.planillero.nombre if self.planillero else None,
            "username": self.planillero.username if self.planillero else None,
            "rol": self.rol.value if hasattr(self.rol, "value") else self.rol,
        }
