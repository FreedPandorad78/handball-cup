"""Freno de fuerza bruta para el login.

El endpoint de login no tenía ningún límite: con contraseñas cortas (el mínimo
del sistema son 4 caracteres) probar combinaciones hasta entrar era cuestión de
segundos, y quien entra puede modificar actas.

Es un contador en memoria del proceso, a propósito: no agrega Redis ni una
dependencia nueva a un proyecto que corre con un solo worker de gunicorn
(ver Procfile). Sus límites, para que queden explícitos:

  - se reinicia con el proceso;
  - con varios workers cada uno lleva su propia cuenta, así que el límite real
    se multiplica por la cantidad de workers.

Aun así sube el costo de un ataque de segundos a horas. Si algún día el
servicio escala a varios workers, esto hay que moverlo a un almacén compartido.

Solo cuentan los intentos FALLIDOS, y un login correcto limpia el contador: un
planillero que se equivoca de tecla en la cancha no se queda afuera.
"""

import os
import time
from threading import Lock

# Un fallo cada 30 s durante 5 minutos sigue siendo un humano tecleando mal.
MAX_INTENTOS = int(os.environ.get("LOGIN_MAX_INTENTOS", 10))
VENTANA_SEGUNDOS = int(os.environ.get("LOGIN_VENTANA_SEGUNDOS", 300))

# Cota de memoria: si se supera, se descartan las claves ya vencidas.
MAX_CLAVES = 10_000

_fallos: dict[str, list[float]] = {}
_lock = Lock()


def _vigentes(marcas, ahora):
    return [t for t in marcas if ahora - t < VENTANA_SEGUNDOS]


def _purgar(ahora):
    """Elimina las claves sin fallos vigentes (llamar con el lock tomado)."""
    for clave in [c for c, marcas in _fallos.items() if not _vigentes(marcas, ahora)]:
        del _fallos[clave]


def segundos_de_bloqueo(clave):
    """Segundos que faltan para poder reintentar, o 0 si no está bloqueado."""
    if MAX_INTENTOS <= 0:  # límite desactivado
        return 0

    ahora = time.time()
    with _lock:
        marcas = _vigentes(_fallos.get(clave, []), ahora)
        if len(marcas) < MAX_INTENTOS:
            return 0
        # Se libera cuando el fallo más viejo sale de la ventana.
        return max(1, int(VENTANA_SEGUNDOS - (ahora - min(marcas))))


def registrar_fallo(clave):
    ahora = time.time()
    with _lock:
        marcas = _vigentes(_fallos.get(clave, []), ahora)
        marcas.append(ahora)
        _fallos[clave] = marcas
        if len(_fallos) > MAX_CLAVES:
            _purgar(ahora)


def limpiar(clave):
    """Un login correcto borra el historial de fallos de esa clave."""
    with _lock:
        _fallos.pop(clave, None)


def reiniciar():
    """Vacía el estado. Para los tests."""
    with _lock:
        _fallos.clear()
