import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent  # backend/

ENTORNOS_VALIDOS = ("development", "staging", "production")
ENTORNO_POR_DEFECTO = "development"


class ConfigError(RuntimeError):
    """Error de configuración detectado al arrancar (falta una variable, etc.)."""


def entorno_actual() -> str:
    env = os.environ.get("FLASK_ENV", ENTORNO_POR_DEFECTO).strip().lower()
    if env not in ENTORNOS_VALIDOS:
        raise ConfigError(
            f"FLASK_ENV='{env}' no es válido. "
            f"Valores permitidos: {', '.join(ENTORNOS_VALIDOS)}."
        )
    return env


def cargar_env_files(env: str = None) -> str:
    """Carga .env.<entorno> y luego .env como base compartida.

    load_dotenv() no sobreescribe variables ya presentes en el entorno, así que
    el orden define la prioridad: variables reales del sistema (Render/Vercel) >
    .env.<entorno> > .env
    """
    env = env or entorno_actual()
    load_dotenv(BASE_DIR / f".env.{env}")
    load_dotenv(BASE_DIR / ".env")
    return env


# Se cargan al importar el módulo para que las clases de config vean los valores.
cargar_env_files()


def normalizar_database_url(url: str) -> str:
    """Render/Heroku entregan 'postgres://'; SQLAlchemy 2.x exige 'postgresql://'."""
    if url and url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql://", 1)
    return url


def resolver_database_uri(env: str) -> str:
    """Devuelve la URL de conexión o falla con un mensaje accionable.

    No hay fallback: una cadena por defecto silenciosa es justo lo que hace que
    la app arranque contra la base equivocada sin que nadie se entere.
    """
    url = os.environ.get("DATABASE_URL", "").strip()
    if not url:
        raise ConfigError(
            "Falta la variable DATABASE_URL (entorno '%s').\n"
            "  · Local: creá backend/.env.development a partir de "
            ".env.development.example\n"
            "  · Servidor: definila en las variables de entorno del servicio\n"
            "  Ejemplo: postgresql://usuario:password@host:5432/handball_cup"
            % env
        )
    return normalizar_database_url(url)


def opciones_engine(uri: str) -> dict:
    """Opciones del pool de conexiones.

    Solo aplican a PostgreSQL: SQLite (usado en tests) no acepta pool_size y
    falla al construir el engine.
    """
    if not uri.startswith("postgresql"):
        return {}
    return {
        # Verifica la conexión antes de usarla. Imprescindible con Postgres
        # gestionado: cierran conexiones ociosas y Render duerme el servicio.
        "pool_pre_ping": True,
        # Recicla antes del timeout típico de los poolers gestionados.
        "pool_recycle": 300,
        "pool_size": int(os.environ.get("DB_POOL_SIZE", 5)),
        "max_overflow": int(os.environ.get("DB_MAX_OVERFLOW", 5)),
        "pool_timeout": int(os.environ.get("DB_POOL_TIMEOUT", 30)),
    }


def parsear_cors_origins(raw: str):
    """Lista de orígenes permitidos a partir de la variable CORS_ORIGINS."""
    if raw.strip() == "*":
        return "*"
    return [o.strip() for o in raw.split(",") if o.strip()]


def _requerir_cors(env: str) -> None:
    """CORS_ORIGINS explícito y con forma de origen. No vale '*'.

    Es la única variable obligatoria que NO rompía nada al faltar: sin ella la
    app arranca con '*' y queda abierta a cualquier dominio, que es justo lo
    que no se nota hasta que importa. Los dos errores de tipeo que se comen una
    tarde -olvidar el https:// y dejar la barra final- también se cortan acá,
    porque el navegador compara el origen carácter por carácter y un
    'handball-cup.vercel.app' o un 'https://x.vercel.app/' fallan en silencio:
    el backend responde 200 y el navegador igual descarta la respuesta.
    """
    raw = os.environ.get("CORS_ORIGINS", "").strip()
    if not raw:
        raise ConfigError(
            f"Falta CORS_ORIGINS en el entorno '{env}'. "
            "Definí el dominio del frontend, por ejemplo: "
            "https://handball-cup.vercel.app"
        )
    if raw == "*":
        raise ConfigError(
            f"CORS_ORIGINS='*' no se admite en el entorno '{env}': deja la API "
            "abierta a cualquier dominio. Poné el dominio del frontend, "
            "separando con comas si hay más de uno."
        )

    problemas = []
    for origen in parsear_cors_origins(raw):
        if not origen.startswith(("http://", "https://")):
            problemas.append(f"  · '{origen}' no empieza con https:// (o http://)")
        elif origen.endswith("/"):
            problemas.append(f"  · '{origen}' termina en '/': sacá la barra final")
    if problemas:
        raise ConfigError(
            f"CORS_ORIGINS mal formado en el entorno '{env}':\n"
            + "\n".join(problemas)
            + "\n  Formato esperado: https://dominio.com[,https://otro.com]"
        )


def _requerir(nombre: str, env: str) -> str:
    valor = os.environ.get(nombre, "").strip()
    if not valor:
        raise ConfigError(
            f"Falta la variable obligatoria {nombre} en el entorno '{env}'. "
            "Definila en las variables de entorno del servicio."
        )
    return valor


class Config:
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    # Una hora no alcanza para planillar: 2x30 min + descanso + cierre del acta
    # se pasa de largo, y al planillero lo expulsaba a mitad de partido perdiendo
    # lo que tuviera sin enviar. 12 h cubre una jornada completa de torneo.
    # Se ajusta con JWT_EXPIRES_SECONDS si se quiere una sesión más corta.
    JWT_ACCESS_TOKEN_EXPIRES = int(
        os.environ.get("JWT_EXPIRES_SECONDS", 12 * 3600)
    )

    SECRET_KEY = os.environ.get("SECRET_KEY", "dev-secret-key")
    JWT_SECRET_KEY = os.environ.get("JWT_SECRET_KEY", "dev-jwt-secret-key")
    ADMIN_USERNAME = os.environ.get("ADMIN_USERNAME", "organizador")
    ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "")

    # Header del que sale la IP real del cliente (para el freno del login).
    # Vacío = la IP de la conexión directa (desarrollo local). NUNCA
    # X-Forwarded-For: el proxy de Render agrega entradas en vez de reemplazar
    # la lista, así que su primer valor lo escribe el cliente y rotándolo se
    # esquivaba el freno por completo.
    CLIENT_IP_HEADER = os.environ.get("CLIENT_IP_HEADER", "").strip()

    @staticmethod
    def validar(env: str) -> None:
        """Comprobaciones extra por entorno (se ejecuta en create_app)."""
        return None


class DevelopmentConfig(Config):
    DEBUG = True


class StagingConfig(Config):
    DEBUG = False
    # Render pasa todo por Cloudflare, que escribe CF-Connecting-IP en cada
    # petición pisando lo que mande el cliente: es la IP real y no se puede
    # falsificar. Se puede cambiar con CLIENT_IP_HEADER si se despliega en
    # otro lado.
    CLIENT_IP_HEADER = (
        os.environ.get("CLIENT_IP_HEADER", "").strip() or "CF-Connecting-IP"
    )

    @staticmethod
    def validar(env: str) -> None:
        for nombre in ("SECRET_KEY", "JWT_SECRET_KEY", "ADMIN_USERNAME", "ADMIN_PASSWORD"):
            _requerir(nombre, env)
        _requerir_cors(env)


class ProductionConfig(Config):
    DEBUG = False
    # Render pasa todo por Cloudflare, que escribe CF-Connecting-IP en cada
    # petición pisando lo que mande el cliente: es la IP real y no se puede
    # falsificar. Se puede cambiar con CLIENT_IP_HEADER si se despliega en
    # otro lado.
    CLIENT_IP_HEADER = (
        os.environ.get("CLIENT_IP_HEADER", "").strip() or "CF-Connecting-IP"
    )

    @staticmethod
    def validar(env: str) -> None:
        for nombre in ("SECRET_KEY", "JWT_SECRET_KEY", "ADMIN_USERNAME", "ADMIN_PASSWORD"):
            _requerir(nombre, env)
        _requerir_cors(env)


config_by_name = {
    "development": DevelopmentConfig,
    "staging": StagingConfig,
    "production": ProductionConfig,
}
