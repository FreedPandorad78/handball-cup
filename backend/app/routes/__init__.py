from .auth import auth_bp
from .sitio import sitio_bp
from .health import health_bp
from .protected import protected_bp
from .equipos import equipos_bp
from .jugadores import jugadores_bp
from .partidos import partidos_bp
from .eventos import eventos_bp
from .estadisticas import estadisticas_bp
from .tiempos_muertos import tiempos_muertos_bp
from .galeria import galeria_bp
from .arbitros import arbitros_bp
from .agenda import agenda_bp
from .planilleros import planilleros_bp
from .transmisiones import transmisiones_bp
from .importacion import importacion_bp
from .usuarios import usuarios_bp
from .inscripciones import inscripciones_bp
from .fixture import fixture_bp

__all__ = [
    "auth_bp",
    "health_bp",
    "protected_bp",
    "equipos_bp",
    "jugadores_bp",
    "partidos_bp",
    "eventos_bp",
    "estadisticas_bp",
    "tiempos_muertos_bp",
    "galeria_bp",
    "arbitros_bp",
    "agenda_bp",
    "planilleros_bp",
    "transmisiones_bp",
    "importacion_bp",
    "usuarios_bp",
    "inscripciones_bp",
    "fixture_bp",
]
