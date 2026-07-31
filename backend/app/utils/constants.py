from app.models.equipo import CategoriaEnum
from app.models.partido import EstadoPartidoEnum
from app.models.evento import TipoEventoEnum

CATEGORIAS_VALIDAS = [c.value for c in CategoriaEnum]
ESTADOS_VALIDOS = [e.value for e in EstadoPartidoEnum]
TIPOS_EVENTO_VALIDOS = [t.value for t in TipoEventoEnum]

# Puntos para la tabla de posiciones
PUNTOS_VICTORIA = 3
PUNTOS_EMPATE = 1
PUNTOS_DERROTA = 0

# Transiciones de estado permitidas para un partido.
# Clave = estado actual, valor = conjunto de estados destino válidos.
TRANSICIONES_ESTADO = {
    EstadoPartidoEnum.PROGRAMADO.value: {EstadoPartidoEnum.EN_CURSO.value},
    EstadoPartidoEnum.EN_CURSO.value: {EstadoPartidoEnum.FINALIZADO.value},
    EstadoPartidoEnum.FINALIZADO.value: set(),
}
