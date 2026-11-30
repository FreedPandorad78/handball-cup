import type { TipoFoto } from "../api/inscripcionesApi";

/**
 * Achica la foto EN EL CELULAR antes de subirla.
 *
 * Una foto de celular pesa 3-8 MB; con datos móviles en una cancha eso son
 * minutos por jugador. Achicada pesa ~150-400 KB y sube en segundos. El
 * backend igual la reprocesa (la endereza, la achica de nuevo y le quita los
 * datos de ubicación), así que esto es solo para que suba rápido: si el
 * navegador no puede leerla, se sube la original y listo.
 */

// Un poco más que lo que guarda el backend (cara 800, documento 1600) para
// que su reproceso no pierda nitidez.
export const LADO_MAXIMO: Record<TipoFoto, number> = { cara: 1200, documento: 2000, reverso: 2000 };
export const CALIDAD_JPEG = 0.85;
/** Igual al límite del backend (MAX_BYTES_FOTO). */
export const MAX_BYTES_FOTO = 10 * 1024 * 1024;

export class FotoInvalida extends Error {}

/** Tamaño final conservando la proporción. Nunca agranda. */
export function medidasObjetivo(
  ancho: number,
  alto: number,
  ladoMaximo: number,
): { ancho: number; alto: number } {
  const mayor = Math.max(ancho, alto);
  if (mayor <= ladoMaximo) return { ancho, alto };
  const escala = ladoMaximo / mayor;
  return {
    ancho: Math.max(1, Math.round(ancho * escala)),
    alto: Math.max(1, Math.round(alto * escala)),
  };
}

function cargarImagen(archivo: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer la imagen"));
    };
    img.src = url;
  });
}

/**
 * La foto lista para subir. Los navegadores actuales ya aplican la rotación
 * del celular (EXIF) al dibujar la imagen, así que la copia sale derecha.
 */
export async function prepararFoto(archivo: File, tipo: TipoFoto): Promise<Blob> {
  if (archivo.type && !archivo.type.startsWith("image/")) {
    throw new FotoInvalida("Eso no es una foto. Elige una imagen (JPG o PNG).");
  }
  try {
    const img = await cargarImagen(archivo);
    const { ancho, alto } = medidasObjetivo(img.naturalWidth, img.naturalHeight, LADO_MAXIMO[tipo]);
    const canvas = document.createElement("canvas");
    canvas.width = ancho;
    canvas.height = alto;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Sin canvas");
    // Fondo blanco: un PNG con transparencia saldría negro en JPEG.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, ancho, alto);
    ctx.drawImage(img, 0, 0, ancho, alto);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", CALIDAD_JPEG),
    );
    if (blob && blob.size > 0 && blob.size < archivo.size) return blob;
  } catch {
    // Formato que el navegador no sabe abrir: se intenta con la original.
  }
  if (archivo.size > MAX_BYTES_FOTO) {
    throw new FotoInvalida("La foto es demasiado pesada (más de 10 MB). Toma otra o elige una más liviana.");
  }
  return archivo;
}
