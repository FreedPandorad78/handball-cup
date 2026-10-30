import re
from urllib.parse import parse_qs, urlparse

from app.schemas import require_json
from app.utils.errors import ValidationError

_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")
_HOSTS = {"youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"}
_PREFIJOS = ("/live/", "/embed/", "/shorts/", "/v/")


def extraer_youtube_id(valor):
    """Código del video a partir de cualquier link de YouTube (o del código solo).

    Acepta youtube.com/watch?v=…, youtu.be/…, /live/…, /embed/… y /shorts/….
    Devuelve None si no es un video de YouTube.
    """
    if not isinstance(valor, str):
        return None
    valor = valor.strip()
    if _ID.match(valor):
        return valor

    try:
        url = urlparse(valor if "://" in valor else f"https://{valor}")
    except ValueError:
        return None
    host = (url.hostname or "").lower()

    candidato = None
    if host == "youtu.be":
        candidato = url.path.strip("/").split("/")[0]
    elif host in _HOSTS:
        if url.path == "/watch":
            candidato = (parse_qs(url.query).get("v") or [None])[0]
        else:
            for prefijo in _PREFIJOS:
                if url.path.startswith(prefijo):
                    candidato = url.path[len(prefijo):].split("/")[0]
                    break

    return candidato if candidato and _ID.match(candidato) else None


def _validate_fields(data, errors, partial):
    cleaned = {}

    if "titulo" in data or not partial:
        titulo = data.get("titulo")
        if not isinstance(titulo, str) or not titulo.strip():
            errors["titulo"] = "El título es obligatorio"
        elif len(titulo.strip()) > 150:
            errors["titulo"] = "El título admite hasta 150 caracteres"
        else:
            cleaned["titulo"] = titulo.strip()

    if "url" in data or not partial:
        youtube_id = extraer_youtube_id(data.get("url"))
        if youtube_id is None:
            errors["url"] = (
                "Pega el link de un video o transmisión de YouTube "
                "(ej: https://youtu.be/abc123XYZ_-)"
            )
        else:
            cleaned["youtube_id"] = youtube_id

    if "en_vivo" in data:
        en_vivo = data.get("en_vivo")
        if not isinstance(en_vivo, bool):
            errors["en_vivo"] = "en_vivo debe ser true o false"
        else:
            cleaned["en_vivo"] = en_vivo

    return cleaned


def validate_create(data):
    data = require_json(data)
    errors = {}
    cleaned = _validate_fields(data, errors, partial=False)
    if errors:
        raise ValidationError(details=errors)
    return cleaned


def validate_update(data):
    data = require_json(data)
    errors = {}
    cleaned = _validate_fields(data, errors, partial=True)
    if errors:
        raise ValidationError(details=errors)
    if not cleaned:
        raise ValidationError(details={"_": "No se enviaron campos para actualizar"})
    return cleaned
