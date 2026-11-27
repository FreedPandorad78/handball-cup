import type { ReglasInscripcion } from "../api/inscripcionesApi";

/**
 * Reglas de la inscripción vigentes. Arrancan con los valores de siempre y el
 * SitioProvider las actualiza con lo que diga el panel. Las funciones de
 * lib/inscripcion las leen de aquí; los componentes, con useSitio().
 */
export const REGLAS_POR_DEFECTO: ReglasInscripcion = {
  min_jugadores: 7,
  max_jugadores: 16,
  max_asistentes: 2,
  max_inscripciones: 8,
};

let actuales: ReglasInscripcion = { ...REGLAS_POR_DEFECTO };

export function reglasActuales(): ReglasInscripcion {
  return actuales;
}

export function fijarReglas(r: Partial<ReglasInscripcion>): ReglasInscripcion {
  actuales = { ...actuales, ...Object.fromEntries(Object.entries(r).filter(([, v]) => typeof v === "number")) };
  return actuales;
}
