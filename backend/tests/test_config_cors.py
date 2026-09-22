"""CORS_ORIGINS: obligatorio y bien formado en staging/producción.

Sin esto la app arrancaba con '*' cuando la variable faltaba, o aceptaba en
silencio un origen mal escrito que el navegador después rechaza.
"""

import pytest

from app.config import ConfigError, ProductionConfig, StagingConfig, parsear_cors_origins


@pytest.fixture()
def entorno_prod(monkeypatch):
    """Todo lo obligatorio definido, salvo lo que cada test quiera romper."""
    for nombre in ("SECRET_KEY", "JWT_SECRET_KEY", "ADMIN_USERNAME", "ADMIN_PASSWORD"):
        monkeypatch.setenv(nombre, "valor-de-prueba")
    return monkeypatch


def test_falta_cors_origins_no_deja_arrancar(entorno_prod):
    entorno_prod.delenv("CORS_ORIGINS", raising=False)
    with pytest.raises(ConfigError, match="Falta CORS_ORIGINS"):
        ProductionConfig.validar("production")


def test_comodin_no_se_admite_en_produccion(entorno_prod):
    entorno_prod.setenv("CORS_ORIGINS", "*")
    with pytest.raises(ConfigError, match="no se admite"):
        ProductionConfig.validar("production")


def test_origen_sin_esquema_se_rechaza(entorno_prod):
    """El error de tipeo clásico: el navegador lo descarta sin decir por qué."""
    entorno_prod.setenv("CORS_ORIGINS", "handball-cup.vercel.app")
    with pytest.raises(ConfigError, match="no empieza con https"):
        ProductionConfig.validar("production")


def test_origen_con_barra_final_se_rechaza(entorno_prod):
    entorno_prod.setenv("CORS_ORIGINS", "https://handball-cup.vercel.app/")
    with pytest.raises(ConfigError, match="barra final"):
        ProductionConfig.validar("production")


def test_origen_valido_pasa(entorno_prod):
    entorno_prod.setenv("CORS_ORIGINS", "https://handball-cup.vercel.app")
    ProductionConfig.validar("production")  # no levanta


def test_varios_origenes_separados_por_coma(entorno_prod):
    entorno_prod.setenv(
        "CORS_ORIGINS",
        "https://handball-cup.vercel.app, https://www.medellinhandballcup.com",
    )
    ProductionConfig.validar("production")


def test_staging_aplica_la_misma_regla(entorno_prod):
    entorno_prod.setenv("CORS_ORIGINS", "*")
    with pytest.raises(ConfigError):
        StagingConfig.validar("staging")


def test_development_sigue_permitiendo_el_comodin():
    """En local el frontend cambia de puerto; ahí '*' es lo práctico."""
    assert parsear_cors_origins("*") == "*"


def test_el_parser_limpia_espacios_y_vacios():
    assert parsear_cors_origins("https://a.com, ,https://b.com ") == [
        "https://a.com",
        "https://b.com",
    ]
