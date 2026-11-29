"""Fotos grandes sin reventar la memoria del servidor (prueba de carga 2026-11-24).

8 fotos originales de 24 MP subiendo a la vez llevaron el servidor a 1,4 GB
(Render Starter tiene 512 MB). Ahora las JPEG se abren ya reducidas y solo se
procesan FOTOS_A_LA_VEZ al tiempo.
"""

import io
import threading
import time

import pytest
from PIL import Image

from app.services import imagenes
from app.services.imagenes import procesar_foto


def _jpeg(ancho, alto, exif=None):
    buf = io.BytesIO()
    kwargs = {"exif": exif} if exif is not None else {}
    Image.new("RGB", (ancho, alto), (30, 90, 160)).save(buf, "JPEG", **kwargs)
    return buf.getvalue()


@pytest.mark.parametrize(
    "ancho, alto, tipo, esperado",
    [
        (5712, 4284, "documento", (1600, 1200)),  # foto de celular de 24 MP
        (4284, 5712, "cara", (600, 800)),
        (4000, 3000, "documento", (1600, 1200)),
        (2000, 1260, "documento", (1600, 1008)),  # ya achicada por el navegador
        (700, 500, "cara", (700, 500)),  # chica: no se agranda
    ],
)
def test_fotos_grandes_quedan_del_tamano_final(ancho, alto, tipo, esperado):
    resultado = Image.open(io.BytesIO(procesar_foto(_jpeg(ancho, alto), tipo)))
    assert resultado.size == esperado


def test_la_jpeg_grande_se_abre_reducida(monkeypatch):
    """Lo que de verdad ahorra memoria: Pillow decodifica la foto a la mitad."""
    vistos = []
    original = Image.Image.thumbnail

    def espiar(self, *args, **kwargs):
        vistos.append(self.size)
        return original(self, *args, **kwargs)

    monkeypatch.setattr(Image.Image, "thumbnail", espiar)
    procesar_foto(_jpeg(5712, 4284), "documento")
    assert vistos == [(2856, 2142)]


def test_girada_y_grande_se_endereza():
    exif = Image.Exif()
    exif[0x0112] = 6  # Orientation: vertical guardada acostada
    resultado = Image.open(io.BytesIO(procesar_foto(_jpeg(5712, 4284, exif), "documento")))
    assert resultado.size == (1200, 1600)


def test_abrirla_reducida_no_la_vuelve_muy_pequena():
    # Documento panorámico: el lado menor (450) cumple el mínimo (400) aunque
    # al abrirla reducida quede en 225.
    resultado = Image.open(io.BytesIO(procesar_foto(_jpeg(6000, 450), "documento")))
    assert resultado.size == (1600, 120)


def test_la_muy_pequena_se_sigue_rechazando():
    with pytest.raises(Exception) as e:
        procesar_foto(_jpeg(1000, 150), "cara")
    assert "muy pequeña" in str(e.value.message)


def test_solo_se_procesan_dos_fotos_a_la_vez(monkeypatch):
    activas, maximo, lock = 0, 0, threading.Lock()

    def lento(*_args):
        nonlocal activas, maximo
        with lock:
            activas += 1
            maximo = max(maximo, activas)
        time.sleep(0.05)
        with lock:
            activas -= 1
        return b"ok"

    monkeypatch.setattr(imagenes, "_procesar", lento)
    hilos = [threading.Thread(target=procesar_foto, args=(b"x", "cara")) for _ in range(8)]
    for h in hilos:
        h.start()
    for h in hilos:
        h.join()
    assert maximo == imagenes.FOTOS_A_LA_VEZ == 2


def test_un_error_libera_el_turno():
    """Una foto inválida no deja el turno ocupado para siempre."""
    for _ in range(imagenes.FOTOS_A_LA_VEZ + 3):
        with pytest.raises(Exception):
            procesar_foto(b"no es una imagen", "cara")
    assert procesar_foto(_jpeg(900, 700), "cara")
