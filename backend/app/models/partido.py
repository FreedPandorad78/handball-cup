import enum
from datetime import datetime, timezone
from app.extensions import db
from app.models.equipo import CategoriaEnum


class EstadoPartidoEnum(str, enum.Enum):
    PROGRAMADO = "PROGRAMADO"
    EN_CURSO = "EN_CURSO"
    FINALIZADO = "FINALIZADO"


class TiempoEnum(str, enum.Enum):
    PRIMER_TIEMPO = "PRIMER_TIEMPO"
    SEGUNDO_TIEMPO = "SEGUNDO_TIEMPO"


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
    grupo = db.Column(db.String(10), nullable=False, server_default="A", default="A")
    fase = db.Column(db.String(50))

    # Cronómetro del acta (timestamps de cada tiempo) y duración configurable.
    # server_default asegura que las filas existentes reciban 30 en la migración.
    duracion_tiempo = db.Column(
        db.Integer, nullable=False, default=30, server_default="30"
    )
    inicio_t1 = db.Column(db.DateTime(timezone=True), nullable=True)
    fin_t1 = db.Column(db.DateTime(timezone=True), nullable=True)
    inicio_t2 = db.Column(db.DateTime(timezone=True), nullable=True)
    fin_t2 = db.Column(db.DateTime(timezone=True), nullable=True)
    # Marcador congelado al finalizar el primer tiempo.
    goles_local_t1 = db.Column(db.Integer, nullable=True)
    goles_visita_t1 = db.Column(db.Integer, nullable=True)
    observaciones = db.Column(db.String(1000), nullable=True)
    # Ver Equipo.origen: NULL = real, "seed_demo" = generado para la demo.
    origen = db.Column(db.String(20), nullable=True, index=True)
    planillero_nombre = db.Column(db.String(150), nullable=True)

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
    tiempos_muertos = db.relationship(
        "TiempoMuerto", back_populates="partido", lazy="dynamic"
    )
    arbitros = db.relationship(
        "Arbitro", secondary="partido_arbitros", lazy="joined"
    )

    __table_args__ = (
        db.CheckConstraint(
            "equipo_local_id != equipo_visitante_id",
            name="ck_partido_equipos_distintos",
        ),
    )

    @property
    def esta_finalizado(self):
        return self.estado == EstadoPartidoEnum.FINALIZADO

    def etapa(self):
        """Etapa del partido: PRIMER_TIEMPO | DESCANSO | SEGUNDO_TIEMPO | FINALIZADO."""
        if self.estado == EstadoPartidoEnum.FINALIZADO:
            return "FINALIZADO"
        if self.inicio_t2:
            return "SEGUNDO_TIEMPO"
        if self.fin_t1:
            return "DESCANSO"
        return "PRIMER_TIEMPO"

    def tiempo_actual(self):
        """Tiempo en juego para etiquetar eventos (None en descanso/finalizado)."""
        etapa = self.etapa()
        if etapa == "SEGUNDO_TIEMPO":
            return TiempoEnum.SEGUNDO_TIEMPO.value
        if etapa == "PRIMER_TIEMPO":
            return TiempoEnum.PRIMER_TIEMPO.value
        return None

    def to_dict(self, public=False):
        # Regla del acta: el público solo ve el marcador cuando FINALIZADO.
        ocultar_marcador = public and not self.esta_finalizado
        data = {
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
            "goles_local": None if ocultar_marcador else self.goles_local,
            "goles_visitante": None if ocultar_marcador else self.goles_visitante,
            "marcador_visible": not ocultar_marcador,
            "categoria": self.categoria.value,
            "grupo": self.grupo,
            "fase": self.fase,
            "duracion_tiempo": self.duracion_tiempo,
            "tiempo_actual": self.tiempo_actual(),
            "etapa": self.etapa(),
            # Datos del acta visibles en el detalle (nulos hasta finalizar).
            "planillero_nombre": self.planillero_nombre,
            "observaciones": self.observaciones,
            "arbitros": [a.to_dict() for a in self.arbitros],
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if not public:
            # Detalle de cronómetro solo para vistas privadas (admin/acta).
            data["cronometro"] = {
                "inicio_t1": self.inicio_t1.isoformat() if self.inicio_t1 else None,
                "fin_t1": self.fin_t1.isoformat() if self.fin_t1 else None,
                "inicio_t2": self.inicio_t2.isoformat() if self.inicio_t2 else None,
                "fin_t2": self.fin_t2.isoformat() if self.fin_t2 else None,
            }
        return data
