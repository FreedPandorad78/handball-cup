"""Datos del torneo editables desde el panel (contacto, redes, responsable)."""
import re

from app.schemas import is_valid_url, require_json
from app.schemas.inscripcion_schema import validar_telefono
from app.utils.errors import ValidationError

_CORREO = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
REDES = ("youtube", "instagram", "facebook", "tiktok", "twitter")
TEXTOS = {
    "ubicacion": 120,
    "responsable_nombre": 150,
    "responsable_nit": 30,
    "responsable_domicilio": 200,
    "plazo_borrado": 200,
}


def validate_sitio(data):
    """Cada campo es opcional; vacío o null = volver al valor de siempre."""
    data = require_json(data)
    errors, cleaned = {}, {}

    def vacio(v):
        return v is None or (isinstance(v, str) and not v.strip())

    if "whatsapp" in data:
        if vacio(data["whatsapp"]):
            cleaned["whatsapp"] = None
        else:
            telefono, error = validar_telefono(data["whatsapp"])
            if error:
                errors["whatsapp"] = error
            else:
                cleaned["whatsapp"] = telefono
    if "email" in data:
        valor = data["email"]
        if vacio(valor):
            cleaned["email"] = None
        elif not isinstance(valor, str) or not _CORREO.match(valor.strip()) or len(valor.strip()) > 120:
            errors["email"] = "Escribe un correo válido."
        else:
            cleaned["email"] = valor.strip().lower()
    for red in REDES:
        if red in data:
            valor = data[red]
            if vacio(valor):
                cleaned[red] = None
            elif not is_valid_url(valor.strip() if isinstance(valor, str) else valor) or len(valor) > 300:
                errors[red] = "Pega el enlace completo, por ejemplo https://instagram.com/tu_torneo"
            else:
                cleaned[red] = valor.strip()
    for campo, largo in TEXTOS.items():
        if campo in data:
            valor = data[campo]
            if vacio(valor):
                cleaned[campo] = None
            elif not isinstance(valor, str) or len(valor.strip()) > largo:
                errors[campo] = f"Máximo {largo} caracteres."
            else:
                cleaned[campo] = " ".join(valor.split())
    if errors:
        raise ValidationError(details=errors)
    if not cleaned:
        raise ValidationError(details={"_": "No se enviaron campos para actualizar"})
    return cleaned
