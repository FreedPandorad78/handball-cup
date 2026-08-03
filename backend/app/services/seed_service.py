"""Semilla de la edición 2023 con equipos confirmados (idempotente).

No inventa equipos: solo carga los listados oficiales. Correr dos veces no
duplica registros (se busca por nombre + categoría + año de edición).
"""

from app.extensions import db
from app.models import Equipo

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
