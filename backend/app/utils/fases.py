"""Fases del torneo.

`Partido.fase` es texto libre en la base (el admin antes lo escribía a mano y la
semilla usa «Clasificación»), así que la regla se apoya en una lista de nombres
aceptados para la fase de grupos, comparados sin tildes ni mayúsculas.
"""

import unicodedata

# Nombres que cuentan como fase de grupos (ya normalizados).
_NOMBRES_GRUPOS = {
    "GRUPOS",
    "GRUPO",
    "FASE DE GRUPOS",
    "FASE GRUPOS",
    "CLASIFICACION",
    "FASE DE CLASIFICACION",
    "CLASIFICATORIA",
    "CLASIFICATORIO",
}


def _normalizar(texto):
    sin_tildes = "".join(
        c
        for c in unicodedata.normalize("NFD", texto)
        if unicodedata.category(c) != "Mn"
    )
    return " ".join(sin_tildes.replace("_", " ").upper().split())


def es_fase_de_grupos(fase):
    """True si el partido suma en la tabla de posiciones.

    Un partido sin fase (filas viejas, de antes de que fuera obligatoria) cuenta
    como de grupos: así no desaparece de la tabla un resultado que ya estaba.
    """
    if fase is None or not str(fase).strip():
        return True
    return _normalizar(str(fase)) in _NOMBRES_GRUPOS


# Grupo de los partidos de la fase final (semis, final, 3.er puesto…): no son
# de ningún grupo y enfrentan a equipos de grupos distintos (A1 vs B2).
GRUPO_FASE_FINAL = "FF"

