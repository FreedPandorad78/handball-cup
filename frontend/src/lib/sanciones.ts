import type { TipoEvento } from "../api/types";

interface Sancion {
  tipo: TipoEvento;
  minuto: number;
  jugador_id: number | null;
  eliminado?: boolean;
}

/**
 * Regla del balonmano: con la descalificación (roja) el jugador sale y su
 * equipo juega con uno menos lo que dura una exclusión: 1 minuto en la fase de
 * grupos y 2 en la fase final (reglamento del torneo, punto 16). El minuto a
 * minuto lo muestra como una línea aparte («1 minuto para el equipo») debajo
 * de la roja.
 *
 * Si la roja vino por la 3.ª exclusión, esos minutos ya los marca la propia
 * exclusión (mismo jugador, mismo minuto): no se repiten.
 */
export function rojaConDosMinutos<T extends Sancion>(roja: T, eventos: T[]): boolean {
  if (roja.tipo !== "TARJETA_ROJA") return false;
  return !eventos.some(
    (e) =>
      e.tipo === "EXCLUSION_2MIN" &&
      !e.eliminado &&
      e.jugador_id === roja.jugador_id &&
      e.minuto === roja.minuto,
  );
}

/** «1 minuto para el equipo» / «2 minutos para el equipo». */
export function minutosParaEquipo(minutos: number): string {
  return `${minutos} ${minutos === 1 ? "minuto" : "minutos"} para el equipo`;
}
