"""Almacenamiento PRIVADO de archivos (fotos de la inscripción).

Dos implementaciones con la misma interfaz (`guardar`, `leer`, `borrar`):

- `AlmacenSupabase`: bucket privado de Supabase Storage, para staging y
  producción. Render no sirve: su disco se borra en cada despliegue.
- `AlmacenLocal`: una carpeta del disco, para desarrollo y tests. Por defecto
  `backend/instance/archivos` (ignorada por git). NUNCA /tmp: macOS la borra
  al reiniciar, y así se perdió la base de desarrollo el 2026-08-04.

Los archivos nunca se exponen con una URL: el backend los lee y los entrega
después de revisar quién los pide (ver routes/inscripciones.py).

Configuración (variables de entorno):
  STORAGE_BACKEND            local | supabase. Por defecto: local en
                             development, supabase en staging/production.
  SUPABASE_URL               https://<ref>.supabase.co
  SUPABASE_SERVICE_KEY       llave secreta del proyecto (solo en el backend)
  SUPABASE_BUCKET            nombre del bucket privado (default: inscripciones)
  LOCAL_STORAGE_DIR          carpeta para el backend local

Si en un servidor falta la configuración la app arranca igual (no debe tumbar
la planilla ni el sitio público); solo las rutas de fotos responden 503.
"""

import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from flask import current_app

from app.utils.errors import APIError

# Las claves las genera el backend: «<inscripcion_id>/<uuid>.jpg». Validarlas
# igual cierra la puerta a un «../» si algún día una clave llegara de afuera.
_CLAVE_VALIDA = re.compile(r"^[0-9]+/[0-9a-f]{32}\.jpg$")
TIMEOUT_SEGUNDOS = 20


class AlmacenNoDisponible(APIError):
    status_code = 503
    code = "STORAGE_UNAVAILABLE"

    def __init__(self, message=None):
        super().__init__(
            message
            or "No se pudo guardar o leer la foto en este momento. Intenta de nuevo en unos minutos."
        )


class ArchivoNoEncontrado(APIError):
    status_code = 404
    code = "NOT_FOUND"


def _validar_clave(clave):
    if not isinstance(clave, str) or not _CLAVE_VALIDA.match(clave):
        raise ValueError(f"Clave de archivo inválida: {clave!r}")


class AlmacenLocal:
    def __init__(self, carpeta):
        self.base = Path(carpeta).resolve()

    def _ruta(self, clave):
        _validar_clave(clave)
        return self.base / clave

    def guardar(self, clave, contenido, content_type="image/jpeg"):
        ruta = self._ruta(clave)
        ruta.parent.mkdir(parents=True, exist_ok=True)
        ruta.write_bytes(contenido)

    def leer(self, clave):
        ruta = self._ruta(clave)
        if not ruta.is_file():
            raise ArchivoNoEncontrado("El archivo no existe")
        return ruta.read_bytes()

    def borrar(self, claves):
        for clave in claves:
            self._ruta(clave).unlink(missing_ok=True)


class AlmacenSupabase:
    """Cliente mínimo de la API de Storage, con la librería estándar.

    No se usa el SDK de Supabase: serían varias dependencias nuevas para tres
    llamadas HTTP.
    """

    def __init__(self, url, llave, bucket):
        self.url = normalizar_url_supabase(url)
        self.llave = llave
        self.bucket = bucket
        self.host = urllib.parse.urlparse(self.url).hostname or "?"

    def _headers(self):
        # Las llaves secretas nuevas («sb_secret_…») no son JWT: van SOLO en
        # `apikey` y la plataforma se encarga del resto. La `service_role`
        # vieja sí es un JWT y además se manda como Bearer.
        headers = {"apikey": self.llave}
        if not self.llave.startswith("sb_"):
            headers["Authorization"] = f"Bearer {self.llave}"
        return headers

    def _pedir(self, metodo, ruta, cuerpo=None, content_type=None):
        headers = self._headers()
        if content_type:
            headers["Content-Type"] = content_type
        req = urllib.request.Request(
            f"{self.url}/storage/v1/{ruta}", data=cuerpo, method=metodo, headers=headers
        )
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT_SEGUNDOS) as res:
                return res.read()
        except urllib.error.HTTPError as e:
            # Storage responde 400 con "not_found" para objetos inexistentes.
            detalle = e.read()[:300].decode("utf-8", "replace")
            if e.code in (400, 404) and "not_found" in detalle.lower().replace(" ", "_"):
                raise ArchivoNoEncontrado("El archivo no existe") from e
            current_app.logger.error("Storage %s %s -> %s %s", metodo, ruta, e.code, detalle)
            raise AlmacenNoDisponible() from e
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            # El host no es secreto y es lo primero que hay que revisar cuando
            # falla el DNS («Name or service not known» = SUPABASE_URL mal).
            current_app.logger.error(
                "Storage %s %s sin respuesta de %s: %s", metodo, ruta, self.host, e
            )
            raise AlmacenNoDisponible() from e

    def _objeto(self, clave):
        _validar_clave(clave)
        return f"{urllib.parse.quote(self.bucket)}/{clave}"

    def guardar(self, clave, contenido, content_type="image/jpeg"):
        self._pedir("POST", f"object/{self._objeto(clave)}", contenido, content_type)

    def leer(self, clave):
        return self._pedir("GET", f"object/authenticated/{self._objeto(clave)}")

    def borrar(self, claves):
        claves = list(claves)
        for clave in claves:
            _validar_clave(clave)
        if not claves:
            return
        cuerpo = json.dumps({"prefixes": claves}).encode()
        self._pedir(
            "DELETE", f"object/{urllib.parse.quote(self.bucket)}", cuerpo, "application/json"
        )


def normalizar_url_supabase(url):
    """Corrige los errores de copia más comunes al pegar la URL del proyecto:
    espacios, barra final y la ruta de una API pegada al final."""
    limpia = (url or "").strip().rstrip("/")
    for sufijo in ("/storage/v1", "/rest/v1", "/auth/v1"):
        if limpia.endswith(sufijo):
            limpia = limpia[: -len(sufijo)]
    return limpia


def crear_almacen(config):
    """Construye el almacén según la configuración, o None si no hay ninguno."""
    backend = (config.get("STORAGE_BACKEND") or "").strip().lower()
    if backend == "local":
        return AlmacenLocal(config["LOCAL_STORAGE_DIR"])
    if backend == "supabase":
        url, llave = config.get("SUPABASE_URL"), config.get("SUPABASE_SERVICE_KEY")
        if url and llave:
            return AlmacenSupabase(url, llave, config.get("SUPABASE_BUCKET") or "inscripciones")
    return None


def almacen():
    """El almacén de la app actual. 503 si no está configurado."""
    instancia = current_app.extensions.get("almacen")
    if instancia is None:
        raise AlmacenNoDisponible(
            "El almacenamiento de fotos no está configurado en este servidor. "
            "Avísale al administrador."
        )
    return instancia


def borrar_sin_fallar(claves):
    """Borra archivos que ya no se usan. Si falla, solo queda registrado.

    Se llama DESPUÉS de confirmar el cambio en la base: un archivo huérfano
    ocupa espacio pero no rompe nada; una persona apuntando a un archivo
    borrado sí.
    """
    claves = [c for c in claves if c]
    if not claves:
        return
    try:
        almacen().borrar(claves)
    except Exception as e:  # noqa: BLE001 — a propósito: nunca romper la petición
        current_app.logger.warning("No se pudieron borrar %s archivo(s): %s", len(claves), e)


def configuracion_por_defecto(env, base_dir):
    """Valores de STORAGE_* para Config, leídos del entorno."""
    backend = os.environ.get("STORAGE_BACKEND", "").strip().lower()
    if not backend:
        backend = "local" if env == "development" else "supabase"
    return {
        "STORAGE_BACKEND": backend,
        "SUPABASE_URL": os.environ.get("SUPABASE_URL", "").strip(),
        "SUPABASE_SERVICE_KEY": os.environ.get("SUPABASE_SERVICE_KEY", "").strip(),
        "SUPABASE_BUCKET": os.environ.get("SUPABASE_BUCKET", "").strip() or "inscripciones",
        "LOCAL_STORAGE_DIR": os.environ.get("LOCAL_STORAGE_DIR", "").strip()
        or str(Path(base_dir) / "instance" / "archivos"),
    }
