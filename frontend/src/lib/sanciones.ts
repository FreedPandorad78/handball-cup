import type { TipoEvento } from "../api/types";

interface Sancion {
  tipo: TipoEvento;
  minuto: number;
  jugador_id: number | null;
  eliminado?: boolean;
}

/**
 * Regla del balonmano: con la descalificación (roja) el jugador sale y su
 * equipo juega 2 minutos con uno menos. El minuto a minuto lo muestra como una
 * línea aparte («2 minutos para el equipo») debajo de la roja.
 *
 * Si la roja vino por la 3.ª exclusión, esos 2 minutos ya los marca la propia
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

export const DOS_MINUTOS_EQUIPO = "2 minutos para el equipo";
