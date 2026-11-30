import type { TipoFoto } from "../api/inscripcionesApi";
import { detectarCaras, type CaraDetectada } from "./detectorCaras";

/**
 * Revisión automática de la foto EN EL CELULAR, antes de subirla: avisa si
 * se ve borrosa, oscura, muy chica o (en la de la cara) si no hay una sola
 * cara centrada. Son AVISOS: el entrenador puede usarla igual, y la revisión
 * del organizador sigue siendo el filtro final. Nunca se sube nada a otro
 * lado: todo se calcula en el teléfono.
 *
 * Si algo falla (navegador viejo, sin canvas, el detector no carga a
 * tiempo), no hay avisos y la foto sigue como siempre: revisar nunca puede
 * impedir inscribir.
 */

/** Lado mayor al que se reduce la foto para medirla (rápido y suficiente). */
const LADO_ANALISIS = 512;

// Umbrales calibrados (2026-11-27) con una foto real y versiones desenfocadas,
// medidas a 512 px: nítida ≈ 170, apenas suave ≈ 36, borrosa ≤ 9 (cara); el
// texto de un documento nítido da miles y borroso, ilegible, < 75. Se eligieron
// bajos a propósito: mejor dejar pasar una regular que molestar con una buena.
export const UMBRALES = {
  nitidezMinima: { cara: 12, documento: 50, reverso: 50 } as Record<TipoFoto, number>,
  brilloMinimo: 45,
  brilloMaximo: 235,
  /** Un poco más que los mínimos del backend (cara 200, documento 400). */
  ladoMinimo: { cara: 300, documento: 600, reverso: 600 } as Record<TipoFoto, number>,
  /** La cara debe ocupar al menos esta fracción del ancho de la foto. */
  anchoCaraMinimo: 0.15,
};

export interface Medidas {
  /** Tamaño ORIGINAL de la foto, en píxeles. */
  ancho: number;
  alto: number;
  /** Luminosidad promedio, 0 (negro) a 255 (blanco). */
  brillo: number;
  /** Varianza del laplaciano: alta = bordes definidos, baja = borrosa. */
  nitidez: number;
}

/** Brillo y nitidez a partir de los píxeles RGBA de un canvas. */
export function medirPixeles(rgba: Uint8ClampedArray, ancho: number, alto: number): { brillo: number; nitidez: number } {
  const gris = new Float32Array(ancho * alto);
  let suma = 0;
  for (let i = 0, p = 0; p < gris.length; i += 4, p++) {
    const v = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
    gris[p] = v;
    suma += v;
  }
  let n = 0;
  let media = 0;
  let m2 = 0;
  for (let y = 1; y < alto - 1; y++) {
    for (let x = 1; x < ancho - 1; x++) {
      const i = y * ancho + x;
      const lap = 4 * gris[i] - gris[i - 1] - gris[i + 1] - gris[i - ancho] - gris[i + ancho];
      // Varianza en una pasada (Welford): sin guardar todos los valores.
      n++;
      const d = lap - media;
      media += d / n;
      m2 += d * (lap - media);
    }
  }
  return { brillo: gris.length ? suma / gris.length : 0, nitidez: n ? m2 / n : 0 };
}

/** Los avisos para el entrenador, en lenguaje simple. Vacío = la foto se ve bien. */
export function avisosFoto(tipo: TipoFoto, m: Medidas, caras: CaraDetectada[] | null): string[] {
  const avisos: string[] = [];
  if (Math.min(m.ancho, m.alto) < UMBRALES.ladoMinimo[tipo]) {
    avisos.push("La foto es muy pequeña. Tómala más de cerca o con la cámara del celular.");
  }
  const oscura = m.brillo < UMBRALES.brilloMinimo;
  if (oscura) {
    avisos.push("La foto está muy oscura. Busca un lugar con más luz.");
  } else if (m.brillo > UMBRALES.brilloMaximo) {
    avisos.push("La foto está muy clara o con reflejo. Evita el flash y la luz directa.");
  }
  // Oscura ya baja el contraste y parece «borrosa»: con un aviso basta.
  if (!oscura && m.nitidez < UMBRALES.nitidezMinima[tipo]) {
    avisos.push(
      tipo !== "cara"
        ? "La foto se ve borrosa y puede que no se lean los datos. Apoya el celular y tómala de nuevo."
        : "La foto se ve borrosa. Quédate quieto y tómala de nuevo.",
    );
  }
  // caras === null: no se pudo revisar (detector no disponible): sin aviso.
  if (tipo === "cara" && caras) {
    if (caras.length === 0) {
      avisos.push("No se ve una cara en la foto. Debe verse la cara de frente, sin gafas oscuras ni gorra.");
    } else if (caras.length > 1) {
      avisos.push("Se ve más de una persona. En la foto debe salir solo el jugador.");
    } else {
      const c = caras[0];
      if (c.ancho < UMBRALES.anchoCaraMinimo) {
        avisos.push("La cara se ve muy lejos. Acércate para que ocupe buena parte de la foto.");
      } else if (c.centroX < 0.2 || c.centroX > 0.8) {
        avisos.push("La cara está muy a un lado. Ponla en el centro de la foto.");
      }
    }
  }
  return avisos;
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

/** Revisa la foto y devuelve los avisos. Nunca lanza: ante cualquier problema, []. */
export async function revisarFoto(archivo: Blob, tipo: TipoFoto): Promise<string[]> {
  try {
    const img = await cargarImagen(archivo);
    const ancho = img.naturalWidth;
    const alto = img.naturalHeight;
    if (!ancho || !alto) return [];
    const escala = Math.min(1, LADO_ANALISIS / Math.max(ancho, alto));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(ancho * escala));
    canvas.height = Math.max(1, Math.round(alto * escala));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return [];
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const { brillo, nitidez } = medirPixeles(data, canvas.width, canvas.height);
    const caras = tipo === "cara" ? await detectarCaras(canvas) : null;
    return avisosFoto(tipo, { ancho, alto, brillo, nitidez }, caras);
  } catch {
    return [];
  }
}
