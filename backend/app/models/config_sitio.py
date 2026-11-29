from datetime import datetime, timezone

from app.extensions import db


def _ahora():
    return datetime.now(timezone.utc)


class ConfigSitio(db.Model):
    """Datos del torneo editables desde el panel, sin tocar código ni redesplegar.

    Una sola fila (id=1). Lo vacío cae al valor de siempre (las variables de
    entorno del frontend), así que crear la tabla no cambia nada visible.
    """

    __tablename__ = "config_sitio"

    id = db.Column(db.Integer, primary_key=True)
    # Contacto de la organización (públicos).
    whatsapp = db.Column(db.String(30), nullable=True)
    email = db.Column(db.String(120), nullable=True)
    ubicacion = db.Column(db.String(120), nullable=True)
    youtube = db.Column(db.String(300), nullable=True)
    instagram = db.Column(db.String(300), nullable=True)
    facebook = db.Column(db.String(300), nullable=True)
    tiktok = db.Column(db.String(300), nullable=True)
    twitter = db.Column(db.String(300), nullable=True)
    # Responsable de los datos, para la política de privacidad (públicos).
    responsable_nombre = db.Column(db.String(150), nullable=True)
    responsable_nit = db.Column(db.String(30), nullable=True)
    responsable_domicilio = db.Column(db.String(200), nullable=True)
    plazo_borrado = db.Column(db.String(200), nullable=True)
    # Ajustes del generador del fixture (días, canchas, horas), en JSON. Solo gestión.
    fixture_ajustes = db.Column(db.Text, nullable=True)
    updated_at = db.Column(db.DateTime(timezone=True), default=_ahora, onupdate=_ahora)

    CAMPOS_PUBLICOS = (
        "whatsapp", "email", "ubicacion", "youtube", "instagram", "facebook", "tiktok", "twitter",
        "responsable_nombre", "responsable_nit", "responsable_domicilio", "plazo_borrado",
    )

    def to_dict(self):
        return {campo: getattr(self, campo) for campo in self.CAMPOS_PUBLICOS}
