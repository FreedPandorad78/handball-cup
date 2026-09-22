"""Separación entre los datos reales del torneo y los de la demo.

Equipos, jugadores y partidos llevan una columna `origen`: `NULL` = dato real,
cualquier otro valor (`"seed_demo"`) = generado por las semillas para poder
mostrar la plataforma antes de tener la inscripción cerrada.

La columna existía desde hace tiempo pero **nadie filtraba por ella**, así que
el sitio público mezclaba las dos cosas: la tabla de posiciones y los goleadores
salían dominados por resultados inventados.

Hay dos formas de resolverlo y conviven:

  · `OCULTAR_DATOS_DEMO=1` — interruptor de entorno. Deja de servir los datos
    demo sin borrarlos, para el día que la inscripción esté cerrada pero
    todavía no se quiera limpiar la base. Viene APAGADO: con él encendido hoy,
    el sitio quedaría prácticamente vacío.

  · `flask limpiar-demo` — borra definitivamente lo marcado como demo, cuando
    ya estén cargados los equipos reales.
"""

import os


def ocultar_demo() -> bool:
    """True si hay que excluir los datos de la demo de las vistas públicas."""
    return os.environ.get("OCULTAR_DATOS_DEMO", "").strip().lower() in (
        "1",
        "true",
        "si",
        "sí",
    )


def solo_reales(query, modelo):
    """Filtra los datos demo si el interruptor está encendido.

    Es un no-op mientras `OCULTAR_DATOS_DEMO` esté apagado, que es el default:
    así este filtro puede estar puesto en todas las consultas públicas sin
    cambiar en nada lo que se ve hoy.
    """
    if not ocultar_demo():
        return query
    return query.filter(modelo.origen.is_(None))
