from .auth import auth_bp
from .health import health_bp
from .protected import protected_bp
from .equipos import equipos_bp
from .jugadores import jugadores_bp
from .partidos import partidos_bp

__all__ = [
    "auth_bp",
    "health_bp",
    "protected_bp",
    "equipos_bp",
    "jugadores_bp",
    "partidos_bp",
]
