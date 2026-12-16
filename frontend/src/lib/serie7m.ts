import type { Partido } from "../api/types";

/**
 * «Pumas gana 4–3 en 7 m»: cómo se definió un empate de la fase final
 * (reglamento, punto 9). Null si no hubo serie de lanzamientos.
 */
export function textoSerie7m(
  p: Pick<Partido, "goles_7m_local" | "goles_7m_visitante" | "equipo_local" | "equipo_visitante">,
): string | null {
  const l = p.goles_7m_local;
  const v = p.goles_7m_visitante;
  if (l == null || v == null || l === v) return null;
  const ganador = l > v ? p.equipo_local?.nombre ?? "Local" : p.equipo_visitante?.nombre ?? "Visitante";
  return `${ganador} gana ${Math.max(l, v)}–${Math.min(l, v)} en 7 m`;
}
