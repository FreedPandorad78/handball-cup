/**
 * Detector de caras que corre EN EL CELULAR (MediaPipe, de Google). La foto
 * nunca sale del teléfono para esto.
 *
 * Pesa ~4 MB la primera vez (después queda en caché del navegador), así que
 * se carga solo cuando el entrenador elige una foto de cara, y si no alcanza
 * a cargar en ESPERA_MS esa foto sigue sin revisión de cara (la siguiente ya
 * lo tendrá listo). Si el navegador no lo soporta, simplemente no se revisa.
 */
import loaderUrl from "@mediapipe/tasks-vision/vision_wasm_internal.js?url";
import binaryUrl from "@mediapipe/tasks-vision/vision_wasm_internal.wasm?url";
import modeloUrl from "../assets/modelos/blaze_face_short_range.tflite?url";
import type { FaceDetector } from "@mediapipe/tasks-vision";

/** Posición de una cara, en fracción del ancho de la foto (0 a 1). */
export interface CaraDetectada {
  centroX: number;
  ancho: number;
}

const ESPERA_MS = 8000;
const CONFIANZA_MINIMA = 0.5;

let cargando: Promise<FaceDetector | null> | null = null;

function cargarDetector(): Promise<FaceDetector | null> {
  if (!cargando) {
    cargando = import("@mediapipe/tasks-vision")
      .then(({ FaceDetector }) =>
        FaceDetector.createFromOptions(
          { wasmLoaderPath: loaderUrl, wasmBinaryPath: binaryUrl },
          {
            baseOptions: { modelAssetPath: modeloUrl, delegate: "CPU" },
            runningMode: "IMAGE",
            minDetectionConfidence: CONFIANZA_MINIMA,
          },
        ),
      )
      .catch(() => {
        cargando = null; // se reintenta con la próxima foto
        return null;
      });
  }
  return cargando;
}

function conLimite<T>(promesa: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([promesa, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

/** Caras en la imagen, o null si no se pudo revisar. */
export async function detectarCaras(imagen: HTMLCanvasElement): Promise<CaraDetectada[] | null> {
  try {
    const detector = await conLimite(cargarDetector(), ESPERA_MS);
    if (!detector) return null;
    const { detections } = detector.detect(imagen);
    const ancho = imagen.width;
    return detections
      .filter((d) => (d.categories[0]?.score ?? 0) >= CONFIANZA_MINIMA && d.boundingBox)
      .map((d) => {
        const caja = d.boundingBox!;
        return { centroX: (caja.originX + caja.width / 2) / ancho, ancho: caja.width / ancho };
      });
  } catch {
    return null;
  }
}
