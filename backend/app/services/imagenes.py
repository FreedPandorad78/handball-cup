"""Procesamiento de las fotos de la inscripción.

Cada foto se abre con Pillow y se vuelve a guardar como JPEG nuevo. Eso:
  - confirma que de verdad es una imagen (un .exe renombrado a .jpg no abre);
  - la endereza según la orientación que guardó el celular;
  - la achica a un tamaño razonable (el celular manda 3-12 MB);
  - borra todos los metadatos, incluida la ubicación GPS de donde se tomó.

Los requisitos son a propósito poco exigentes (lo pidieron los organizadores):
solo se rechaza lo que no se puede usar.
"""

import io
import warnings

from PIL import Image, ImageOps, UnidentifiedImageError

from app.utils.errors import ValidationError

MAX_BYTES_FOTO = 10 * 1024 * 1024
# Más de esto huele a imagen armada para reventar la memoria al abrirla.
MAX_PIXELES = 60_000_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELES

# tipo -> (lado mayor máximo al guardar, lado menor mínimo aceptado)
TAMANOS = {
    "cara": (800, 200),
    "documento": (1600, 400),
}
FORMATOS_ACEPTADOS = {"JPEG", "PNG", "WEBP", "MPO"}  # MPO: JPEG de algunas cámaras
CALIDAD_JPEG = 85


def _error(mensaje):
    return ValidationError(message=mensaje, details={"archivo": mensaje})


def procesar_foto(contenido, tipo):
    """Devuelve los bytes del JPEG listo para guardar, o lanza 422 explicando."""
    if tipo not in TAMANOS:
        raise _error("Tipo de foto inválido.")
    if not contenido:
        raise _error("No llegó ninguna foto. Vuelve a elegirla.")
    if len(contenido) > MAX_BYTES_FOTO:
        raise _error("La foto pesa más de 10 MB. Toma otra o elige una más liviana.")

    lado_max, lado_min = TAMANOS[tipo]
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            imagen = Image.open(io.BytesIO(contenido))
            formato = imagen.format
            imagen.load()
    except (UnidentifiedImageError, Image.DecompressionBombError, Image.DecompressionBombWarning, OSError):
        raise _error(
            "No pudimos leer la foto. Tómala de nuevo con la cámara o envíala como JPG o PNG."
        )

    if formato not in FORMATOS_ACEPTADOS:
        raise _error("Ese formato de foto no sirve. Usa JPG o PNG.")

    imagen = ImageOps.exif_transpose(imagen)
    if min(imagen.size) < lado_min:
        raise _error(
            "La foto es muy pequeña y no se distingue. Tómala más de cerca o con mejor resolución."
        )

    # Transparencias (PNG) sobre blanco: JPEG no las admite.
    if imagen.mode in ("RGBA", "LA", "P"):
        imagen = imagen.convert("RGBA")
        fondo = Image.new("RGB", imagen.size, (255, 255, 255))
        fondo.paste(imagen, mask=imagen.split()[-1])
        imagen = fondo
    elif imagen.mode != "RGB":
        imagen = imagen.convert("RGB")

    imagen.thumbnail((lado_max, lado_max), Image.LANCZOS)

    salida = io.BytesIO()
    # Sin exif=...: el archivo nuevo no lleva ningún metadato del original.
    imagen.save(salida, format="JPEG", quality=CALIDAD_JPEG, optimize=True)
    return salida.getvalue()
