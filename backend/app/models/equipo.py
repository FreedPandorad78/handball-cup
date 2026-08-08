import enum
from datetime import datetime, timezone
from app.extensions import db


class CategoriaEnum(str, enum.Enum):
    CADETE_MASCULINO = "CADETE_MASCULINO"
    CADETE_FEMENINO = "CADETE_FEMENINO"
    INFANTIL_MASCULINO = "INFANTIL_MASCULINO"
    INFANTIL_FEMENINO = "INFANTIL_FEMENINO"


# Paleta estable para derivar el color de cada equipo por su id (timeline/UI).
COLOR_PALETTE = [
    "#2a6f97",
    "#c8a84b",
    "#b5651d",
    "#5c8001",
    "#7b2cbf",
    "#c9184a",
    "#118ab2",
    "#e07a5f",
]


def color_por_id(equipo_id: int) -> str:
    return COLOR_PALETTE[(equipo_id or 0) % len(COLOR_PALETTE)]


class Equipo(db.Model):
    __tablename__ = "equipos"

    id = db.Column(db.Integer, primary_key=True)
    nombre = db.Column(db.String(100), nullable=False)
    logo_url = db.Column(db.String(500))
    categoria = db.Column(
        db.Enum(CategoriaEnum, native_enum=False, length=30), nullable=False
    )
    # Grupo dentro de la categoría (ej. "A") y edición del torneo.
    grupo = db.Column(db.String(10), nullable=False, server_default="A", default="A")
    anio_edicion = db.Column(db.Integer, nullable=True)
    # Procedencia del registro: NULL = real (inscripción oficial o alta manual),
    # "seed_demo" = relleno generado para la demo. Permite identificar y retirar
    # los datos de demostración antes de operar el torneo de verdad.
    origen = db.Column(db.String(20), nullable=True, index=True)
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
            "grupo": self.grupo,
            "anio_edicion": self.anio_edicion,
            "origen": self.origen,
            "color": color_por_id(self.id),
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
