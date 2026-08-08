"""Semilla de la edición 2023 con equipos confirmados (idempotente).

No inventa equipos: solo carga los listados oficiales. Correr dos veces no
duplica registros (se busca por nombre + categoría + año de edición).
"""

import os

from app.extensions import db
from app.models import Equipo
from app.models.equipo import CategoriaEnum

ANIO_EDICION = 2023
GRUPO = "A"

# Equipos confirmados 2023 por categoría (todos en Grupo A).
EQUIPOS_2023 = {
    "CADETE_MASCULINO": [
        "CORAZONISTA MED_A",
        "CORAZONISTA MED_B",
        "CORAZONISTA MED_C",
        "CUYABROS",
        "PUNTA ARENAS CHILE A",
        "PUNTA ARENAS CHILE B",
    ],
    "CADETE_FEMENINO": [
        "CORAZONISTA MED_A",
        "CORAZONISTA MED_B",
        "CORAZONISTA MED_C",
        "CUYABROS",
        "LHESP BRASIL",
        "PUNTA ARENAS CHILE",
    ],
    "INFANTIL_MASCULINO": [
        "LHESP BRASIL",
        "CORAZONISTA MED_A",
        "COLBOY",
        "PUNTA ARENAS CHILE",
        "CORAZONISTA MED_T",
        "COLOMBO BRITANICO",
        "SAN JOSE PERU",
        "CORAZONISTA MED_B",
        "CORAZONISTA MED_C",
    ],
    # Infantil Femenino: categoría creada, sin equipos confirmados aún.
    "INFANTIL_FEMENINO": [],
}


def seed_2023():
    """Crea los equipos 2023 que falten. Devuelve (creados, existentes)."""
    creados = 0
    existentes = 0
    for categoria, nombres in EQUIPOS_2023.items():
        for nombre in nombres:
            ya = Equipo.query.filter_by(
                nombre=nombre, categoria=categoria, anio_edicion=ANIO_EDICION
            ).first()
            if ya:
                existentes += 1
                continue
            db.session.add(
                Equipo(
                    nombre=nombre,
                    categoria=categoria,
                    grupo=GRUPO,
                    anio_edicion=ANIO_EDICION,
                )
            )
            creados += 1
    db.session.commit()
    return creados, existentes


def seed_planillero_demo():
    """Crea un planillero inicial SOLO si las credenciales vienen por entorno.

    No se hardcodea ninguna credencial: si SEED_PLANILLERO_USERNAME o
    SEED_PLANILLERO_PASSWORD no están definidas, se omite el paso.
    """
    from app.models import Planillero

    username = os.environ.get("SEED_PLANILLERO_USERNAME", "").strip()
    password = os.environ.get("SEED_PLANILLERO_PASSWORD", "").strip()
    if not username or not password:
        return "omitido (SEED_PLANILLERO_USERNAME/PASSWORD no definidas)"

    if Planillero.query.filter_by(username=username).first():
        return f"ya existía ({username})"

    p = Planillero(
        nombre=os.environ.get("SEED_PLANILLERO_NOMBRE", username),
        username=username,
        activo=True,
    )
    p.set_password(password)
    db.session.add(p)
    db.session.commit()
    return f"creado ({username})"


def resumen_catalogos():
    """Estado de categorías y grupos.

    Ojo: ni las categorías ni los grupos son tablas. Las categorías viven en
    CategoriaEnum (código) y el grupo es una columna de Equipo/Partido con
    server_default 'A'. No hay nada que sembrar; esto verifica y reporta.
    """
    categorias = [c.value for c in CategoriaEnum]
    grupos = [
        g[0]
        for g in db.session.query(Equipo.grupo).distinct().order_by(Equipo.grupo).all()
    ]
    por_categoria = {
        c: db.session.query(Equipo).filter_by(categoria=c).count() for c in categorias
    }
    return {"categorias": categorias, "grupos": grupos, "equipos_por_categoria": por_categoria}


def seed_all():
    """Ejecuta todas las semillas en orden. Idempotente de punta a punta."""
    from app.services import arbitro_service

    creados_eq, existentes_eq = seed_2023()
    creados_arb = arbitro_service.seed_arbitros()
    planillero = seed_planillero_demo()
    return {
        "equipos_2023": {"creados": creados_eq, "ya_existian": existentes_eq},
        "arbitros": {"creados": creados_arb},
        "planillero": planillero,
        "catalogos": resumen_catalogos(),
    }
