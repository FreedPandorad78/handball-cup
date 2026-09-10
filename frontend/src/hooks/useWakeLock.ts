import { useEffect } from "react";

interface WakeLockSentinel {
  release: () => Promise<void>;
  addEventListener: (tipo: string, cb: () => void) => void;
}

/**
 * Mantiene la pantalla encendida mientras se planilla.
 *
 * Sin esto el celular se bloquea a los 30 s y el planillero pierde tiempo
 * desbloqueándolo entre gol y gol, justo cuando no puede despegar la vista de
 * la cancha.
 *
 * La API solo existe en contextos seguros (https) y en algunos navegadores; si
 * no está, esto no hace nada y la planilla funciona igual.
 */
export function useWakeLock(activo: boolean) {
  useEffect(() => {
    if (!activo) return;

    const nav = navigator as Navigator & {
      wakeLock?: { request: (tipo: "screen") => Promise<WakeLockSentinel> };
    };
    if (!nav.wakeLock) return;

    let sentinel: WakeLockSentinel | null = null;
    let cancelado = false;

    const pedir = async () => {
      try {
        const s = await nav.wakeLock!.request("screen");
        if (cancelado) {
          s.release();
          return;
        }
        sentinel = s;
      } catch {
        /* el navegador lo negó (batería baja, pestaña oculta): seguimos sin él */
      }
    };

    // El sistema suelta el bloqueo al minimizar la app; hay que volver a pedirlo.
    const alVolver = () => {
      if (document.visibilityState === "visible") pedir();
    };

    pedir();
    document.addEventListener("visibilitychange", alVolver);

    return () => {
      cancelado = true;
      document.removeEventListener("visibilitychange", alVolver);
      sentinel?.release().catch(() => {});
    };
  }, [activo]);
}
