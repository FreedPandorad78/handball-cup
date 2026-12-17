import enum
from datetime import datetime, timezone
from app.extensions import db
from app.models.equipo import CategoriaEnum


# Constancia que deja `reabrir_partido` en las observaciones del acta. Es lo
# que permite saber, sin una columna nueva, que el acta se está corrigiendo.
MARCA_ACTA_REABIERTA = "[Acta reabierta"

# Tope del minuto de un evento. No es la duración del partido (esa varía según
# el día): solo ataja un dedazo de tres cifras.
MINUTO_MAXIMO = 99


class EstadoPartidoEnum(str, enum.Enum):
    PROGRAMADO = "PROGRAMADO"
    EN_CURSO = "EN_CURSO"
    FINALIZADO = "FINALIZADO"


class TiempoEnum(str, enum.Enum):
    PRIMER_TIEMPO = "PRIMER_TIEMPO"
    SEGUNDO_TIEMPO = "SEGUNDO_TIEMPO"


TIEMPOS_VALIDOS = (TiempoEnum.PRIMER_TIEMPO.value, TiempoEnum.SEGUNDO_TIEMPO.value)


class Partido(db.Model):
    __tablename__ = "partidos"

    id = db.Column(db.Integer, primary_key=True)
    equipo_local_id = db.Column(
        db.Integer, db.ForeignKey("equipos.id"), nullable=False, index=True
    )
    equipo_visitante_id = db.Column(
        db.Integer, db.ForeignKey("equipos.id"), nullable=False, index=True
    )
    fecha = db.Column(db.Date, nullable=False, index=True)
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
    # Lanzamientos de 7 m (reglamento, punto 9): solo en partidos de
    # eliminación que terminan empatados tras la prórroga. Van aparte de
    # goles_local/goles_visitante, que salen de los goles anotados en la
    # planilla y son los que suman a los goleadores. Nulos si no hubo serie.
    goles_7m_local = db.Column(db.Integer, nullable=True)
    goles_7m_visitante = db.Column(db.Integer, nullable=True)
    # Verificación de Estadísticas: comparan la planilla física con la digital.
    # NULL = pendiente; VERIFICADA o CON_DIFERENCIAS (con nota). Se vuelve a
    # pendiente al reabrir el acta.
    verificacion = db.Column(db.String(20), nullable=True, index=True)
    verificacion_nota = db.Column(db.String(500), nullable=True)
    verificado_por = db.Column(db.String(150), nullable=True)
    verificado_en = db.Column(db.DateTime(timezone=True), nullable=True)
    # Jugador más valioso, lo elige la mesa al cerrar el acta. Nulo en los
    # partidos cerrados antes de que existiera.
    mvp_jugador_id = db.Column(
        db.Integer,
        db.ForeignKey("jugadores.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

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
    mvp = db.relationship("Jugador", foreign_keys=[mvp_jugador_id])
    eventos = db.relationship("Evento", back_populates="partido", lazy="dynamic")
    tiempos_muertos = db.relationship(
        "TiempoMuerto", back_populates="partido", lazy="dynamic"
    )
    arbitros = db.relationship(
        "Arbitro", secondary="partido_arbitros", lazy="joined"
    )
    # Los dos puestos de la mesa (anotador + cronometrista). delete-orphan para
    # que borrar un partido no deje asignaciones huérfanas violando la FK.
    planilleros_asignados = db.relationship(
        "PartidoPlanillero",
        back_populates="partido",
        lazy="joined",
        cascade="all, delete-orphan",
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

    def minuto_maximo(self):
        """Minuto más alto que se puede registrar.

        Ya no depende de la duración: los partidos se alargan o se recortan
        según el día (a veces se acorta el tiempo para cumplir la programación)
        y la planilla no debe impedir registrar un gol del minuto 23 en un
        tiempo «de 20». El tope solo ataja dedazos de tres cifras.
        """
        return MINUTO_MAXIMO

    def minuto_minimo(self):
        """Minuto más bajo que la planilla deja elegir: siempre 0.

        Antes el 2do tiempo arrancaba en el minuto `duracion_tiempo`, pero si
        el 1er tiempo se recortaba (p. ej. a 15 de 20) el planillero no podía
        escribir el minuto 16. La mitad del evento ya no sale del minuto sino
        de la etapa en que se tocó (ver `tiempo_de_evento`).
        """
        return 0

    def verificacion_dict(self):
        return {
            "estado": self.verificacion or "PENDIENTE",
            "nota": self.verificacion_nota,
            "por": self.verificado_por,
            "en": self.verificado_en.isoformat() if self.verificado_en else None,
        }

    def acta_reabierta(self):
        """True si un administrador reabrió el acta para corregirla."""
        return MARCA_ACTA_REABIERTA in (self.observaciones or "")

    def tiempo_de_evento(self, minuto, tiempo_cliente=None):
        """Mitad a la que pertenece un evento.

        Casi siempre es la que se está jugando. Dos excepciones:
          · un registro del 1er tiempo que quedó en la cola del celular sin
            señal y llega ya empezado el 2do: la planilla manda la mitad en que
            se tocó (`tiempo_cliente`), y esa manda;
          · corregir un acta reabierta: `reabrir_partido` deja el partido en el
            2do tiempo, pero puede hacer falta cargar un gol del 1ro. Ahí la
            planilla no sabe la mitad y se deduce del minuto, tomando la
            duración del tiempo como referencia.
        Si no llega `tiempo_cliente` (una cola guardada por una versión vieja
        de la planilla) también se deduce del minuto, como antes.
        """
        actual = self.tiempo_actual()
        if actual != TiempoEnum.SEGUNDO_TIEMPO.value:
            return actual
        if tiempo_cliente in TIEMPOS_VALIDOS and not self.acta_reabierta():
            return tiempo_cliente
        if minuto < self.duracion_tiempo:
            return TiempoEnum.PRIMER_TIEMPO.value
        return actual

    def firma_mesa(self):
        """«Ana Gómez y Luis Paz» (o solo «Ana Gómez») para firmar el acta.

        Vive en el modelo y no en planillero_service porque partido_service la
        necesita al finalizar, y ese servicio no puede importar al otro (ya hay
        una dependencia en sentido contrario).
        """
        # Sin puestos (la mesa es 1 o 2 personas que hacen lo mismo): solo los
        # nombres, el planillero principal primero.
        filas = sorted(
            self.planilleros_asignados,
            key=lambda a: getattr(a.rol, "value", a.rol),
        )
        return " y ".join(a.planillero.nombre for a in filas if a.planillero)

    def mvp_dict(self):
        j = self.mvp
        if not j:
            return None
        return {
            "jugador_id": j.id,
            "nombre": j.nombre,
            "numero_camiseta": j.numero_camiseta,
            "foto_url": j.foto_url,
            "equipo_id": j.equipo_id,
        }

    def to_dict(self, public=False):
        # El público ve el marcador en vivo (EN_CURSO) y al final. Antes solo
        # al FINALIZAR; la organización pidió seguirlo en vivo (17-dic-2026).
        # El MVP sí espera al cierre del acta.
        ocultar_marcador = public and self.estado not in (
            EstadoPartidoEnum.EN_CURSO,
            EstadoPartidoEnum.FINALIZADO,
        )
        ocultar_mvp = public and not self.esta_finalizado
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
            # Marcador al descanso: campo estándar del acta de balonmano. Sigue
            # la misma regla de visibilidad que el marcador final; queda en
            # null mientras no se haya cerrado el primer tiempo.
            "goles_local_t1": None if ocultar_marcador else self.goles_local_t1,
            "goles_visitante_t1": None if ocultar_marcador else self.goles_visita_t1,
            "categoria": self.categoria.value,
            "grupo": self.grupo,
            "fase": self.fase,
            "duracion_tiempo": self.duracion_tiempo,
            "tiempo_actual": self.tiempo_actual(),
            "etapa": self.etapa(),
            # Tope de minuto de la etapa actual: la planilla acota su control
            # con esto en vez de recalcular la regla por su cuenta.
            "minuto_maximo": self.minuto_maximo(),
            "minuto_minimo": self.minuto_minimo(),
            # Datos del acta visibles en el detalle (nulos hasta finalizar).
            "planillero_nombre": self.planillero_nombre,
            # La mesa trae el usuario con que entra cada planillero: no es
            # público (revisión de roles 2026-11-27). El sitio público no la usa.
            "planilleros": [] if public else [a.to_dict() for a in self.planilleros_asignados],
            "observaciones": self.observaciones,
            # El público lo ve con el resultado: al terminar el partido.
            "mvp": None if ocultar_marcador or ocultar_mvp else self.mvp_dict(),
            # Serie de 7 m tras el empate (null si no hubo).
            "goles_7m_local": None if ocultar_marcador else self.goles_7m_local,
            "goles_7m_visitante": None if ocultar_marcador else self.goles_7m_visitante,
            "arbitros": [a.to_dict() for a in self.arbitros],
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if not public:
            data["verificacion"] = self.verificacion_dict()
            data["acta_reabierta"] = self.acta_reabierta()
            # Detalle de cronómetro solo para vistas privadas (admin/acta).
            data["cronometro"] = {
                "inicio_t1": self.inicio_t1.isoformat() if self.inicio_t1 else None,
                "fin_t1": self.fin_t1.isoformat() if self.fin_t1 else None,
                "inicio_t2": self.inicio_t2.isoformat() if self.inicio_t2 else None,
                "fin_t2": self.fin_t2.isoformat() if self.fin_t2 else None,
            }
        return data
