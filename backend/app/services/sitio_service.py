import json

from app.extensions import db
from app.models import ConfigSitio
from app.schemas.fixture_schema import validate_config as validar_config_fixture
from app.utils.errors import ValidationError


def get_sitio():
    """La fila única; se crea vacía la primera vez (vacío = valores de siempre)."""
    sitio = db.session.get(ConfigSitio, 1)
    if sitio is None:
        sitio = ConfigSitio(id=1)
        db.session.add(sitio)
        db.session.commit()
    return sitio


def datos_publicos():
    return get_sitio().to_dict()


def actualizar(data):
    sitio = get_sitio()
    for campo, valor in data.items():
        setattr(sitio, campo, valor)
    db.session.commit()
    return sitio.to_dict()


# --- Ajustes del fixture, compartidos entre organizadores ---------------------


def ajustes_fixture():
    texto = get_sitio().fixture_ajustes
    if not texto:
        return None
    try:
        return json.loads(texto)
    except ValueError:
        return None


def guardar_ajustes_fixture(data):
    """Se validan con las mismas reglas del generador (sin las categorías,
    que se eligen cada vez) y se guardan para cualquier organizador."""
    if not isinstance(data, dict):
        raise ValidationError(details={"_": "Envía los ajustes del fixture."})
    ajustes = {k: v for k, v in data.items() if k != "categorias"}
    limpio = validar_config_fixture({**ajustes, "categorias": ["CADETE_MASCULINO"]})
    limpio.pop("categorias", None)
    guardado = {k: ajustes[k] for k in ajustes if k in limpio or k in ("dias_sin_partidos",)}
    sitio = get_sitio()
    sitio.fixture_ajustes = json.dumps(guardado, ensure_ascii=False)
    db.session.commit()
    return guardado
