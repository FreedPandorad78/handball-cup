"""Ventana de inicio de partido y el huso horario del torneo.

El fixture guarda hora de cancha (Colombia, UTC-5). Render corre en UTC. Si la
comparación se hace con datetimes ingenuos, en el servidor da 300 minutos de
diferencia y la ventana rechaza todos los partidos, incluso el que está por
empezar puntual.
"""

import os
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

import pytest

from app.config import ConfigError
from app.services.partido_service import _validar_ventana_inicio, zona_torneo
from app.utils.errors import ConflictError

BOGOTA = ZoneInfo("America/Bogota")


class PartidoFalso:
    def __init__(self, fecha, hora):
        self.fecha = fecha
        self.hora = hora


@pytest.fixture(autouse=True)
def _ventana_activa(monkeypatch):
    """La ventana viene desactivada de fábrica; acá se prueba encendida."""
    monkeypatch.setenv("VENTANA_INICIO_MINUTOS", "60")
    yield


def _partido_a_esta_hora():
    """Un partido programado justo ahora, en hora de Colombia."""
    ahora = datetime.now(BOGOTA)
    return PartidoFalso(ahora.date(), time(ahora.hour, ahora.minute))


def test_un_partido_a_su_hora_se_puede_iniciar():
    _validar_ventana_inicio(_partido_a_esta_hora())  # no levanta


def test_sigue_valiendo_con_el_servidor_en_utc(monkeypatch):
    """El caso de Render. Antes acá fallaba con ~300 minutos de diferencia."""
    monkeypatch.setenv("TZ", "UTC")
    time_mod = pytest.importorskip("time")
    if hasattr(time_mod, "tzset"):
        time_mod.tzset()
    try:
        _validar_ventana_inicio(_partido_a_esta_hora())
    finally:
        os.environ.pop("TZ", None)
        if hasattr(time_mod, "tzset"):
            time_mod.tzset()


def test_un_partido_de_ayer_sigue_bloqueado():
    """El arreglo no puede volver permisiva a la ventana."""
    ayer = datetime.now(BOGOTA) - timedelta(days=1)
    with pytest.raises(ConflictError, match="Solo puede iniciarse"):
        _validar_ventana_inicio(PartidoFalso(ayer.date(), ayer.time()))


def test_desactivada_por_defecto(monkeypatch):
    monkeypatch.setenv("VENTANA_INICIO_MINUTOS", "0")
    viejo = datetime.now(BOGOTA) - timedelta(days=30)
    _validar_ventana_inicio(PartidoFalso(viejo.date(), viejo.time()))  # no levanta


def test_zona_por_defecto_es_colombia(monkeypatch):
    monkeypatch.delenv("TZ_TORNEO", raising=False)
    assert zona_torneo() == ZoneInfo("America/Bogota")


def test_zona_configurable(monkeypatch):
    monkeypatch.setenv("TZ_TORNEO", "America/Mexico_City")
    assert zona_torneo() == ZoneInfo("America/Mexico_City")


def test_zona_invalida_avisa_en_vez_de_asumir_utc(monkeypatch):
    monkeypatch.setenv("TZ_TORNEO", "Marte/Olympus")
    with pytest.raises(ConfigError, match="no es un huso horario válido"):
        zona_torneo()
