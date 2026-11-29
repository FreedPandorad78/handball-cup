from app.models.equipo import CategoriaEnum
from app.models.partido import EstadoPartidoEnum
from app.models.evento import TipoEventoEnum

CATEGORIAS_VALIDAS = [c.value for c in CategoriaEnum]
ESTADOS_VALIDOS = [e.value for e in EstadoPartidoEnum]
TIPOS_EVENTO_VALIDOS = [t.value for t in TipoEventoEnum]

# Puntos para la tabla de posiciones (regla oficial del torneo).
PUNTOS_VICTORIA = 2
PUNTOS_EMPATE = 1
PUNTOS_DERROTA = 0

# Transiciones de estado permitidas para un partido.
# Clave = estado actual, valor = conjunto de estados destino válidos.
TRANSICIONES_ESTADO = {
    EstadoPartidoEnum.PROGRAMADO.value: {EstadoPartidoEnum.EN_CURSO.value},
    EstadoPartidoEnum.EN_CURSO.value: {EstadoPartidoEnum.FINALIZADO.value},
    EstadoPartidoEnum.FINALIZADO.value: set(),
}

# Reglas de negocio del acta oficial de balonmano.
DURACION_TIEMPO_DEFAULT = 30          # minutos por tiempo
MAX_GOLES_POR_EQUIPO = 50             # límite de goles por equipo/partido
MAX_TIEMPOS_MUERTOS = 3               # tiempos muertos por equipo/partido
MAX_AMONESTACIONES_JUGADOR = 1        # amonestaciones (amarilla) por jugador/partido
EXCLUSIONES_PARA_DESCALIFICAR = 3     # a la 3ª exclusión de 2min => descalificación

# Longitud mínima de la contraseña de un planillero. Con 4 caracteres y un
# login sin freno, adivinarla era trivial; el freno vive en utils/rate_limit.py
# y esto es la otra mitad. Solo aplica al crear o cambiar una contraseña: las
# que ya existen siguen funcionando.
MIN_PASSWORD_PLANILLERO = 8

# --- Inscripción de equipos (requisitos de los organizadores, 2026-11) -----
MAX_JUGADORES_INSCRIPCION = 16
MAX_ASISTENTES_INSCRIPCION = 2        # además del entrenador
# Por confirmar con la organización. 7 es lo que hace falta para salir a la
# cancha completo en balonmano; mientras no digan otra cosa, se exige al enviar.
MIN_JUGADORES_INSCRIPCION = 7
# Tope de equipos por cuenta de entrenador: frena el abuso del registro abierto
# (cada equipo sube hasta 38 fotos) sin estorbar a un colegio con varias
# categorías.
MAX_INSCRIPCIONES_POR_DELEGADO = 8
# Versión del texto de la política de privacidad que se acepta. Si el texto
# cambia, se sube la versión: cada aceptación queda guardada con la suya.
VERSION_POLITICA_PRIVACIDAD = "2026-11"
