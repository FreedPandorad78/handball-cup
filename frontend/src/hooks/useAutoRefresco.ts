import { useEffect, useRef } from "react";

interface Opciones {
  /** Milisegundos entre refrescos. Por defecto 30 s. */
  intervalo?: number;
  /**
   * Si es false no refresca nada. Sirve para no consultar de más cuando ya no
   * hay nada que pueda cambiar (un partido finalizado, por ejemplo).
   */
  activo?: boolean;
}

/**
 * Refresca datos cada cierto tiempo mientras la pestaña esté a la vista.
 *
 * Las vistas públicas se quedaban congeladas en lo que hubiera al cargar: quien
 * seguía un partido desde la tribuna tenía que recargar a mano para ver si el
 * marcador había cambiado.
 *
 * Dos detalles que evitan gastar datos y batería al pedo:
 *   · con la pestaña oculta no se refresca (nadie está mirando);
 *   · al volver a ella se refresca de inmediato, así lo primero que se ve ya
 *     está al día en vez de esperar al siguiente intervalo.
 */
export function useAutoRefresco(
  refrescar: () => void | Promise<void>,
  { intervalo = 30_000, activo = true }: Opciones = {},
) {
  // Ref para que cambiar la función no reinicie el temporizador en cada render.
  const refrescarRef = useRef(refrescar);
  refrescarRef.current = refrescar;

  useEffect(() => {
    if (!activo) return;

    const visible = () => document.visibilityState === "visible";
    const tick = () => {
      if (visible()) refrescarRef.current();
    };

    const timer = window.setInterval(tick, intervalo);
    document.addEventListener("visibilitychange", tick);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [intervalo, activo]);
}
