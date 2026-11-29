/** Utilidades del generador del fixture (sin React, para poder probarlas). */

export const LETRAS_GRUPO = ["A", "B", "C", "D", "E", "F", "G", "H"] as const;

/** Días "AAAA-MM-DD" entre dos fechas, inclusive. Vacío si el rango no sirve. */
export function diasEntre(desde: string, hasta: string, maximo = 31): string[] {
  const re = /^\d{4}-\d{2}-\d{2}$/;
  if (!re.test(desde) || !re.test(hasta) || hasta < desde) return [];
  const dias: string[] = [];
  const d = new Date(`${desde}T12:00:00Z`);
  while (dias.length < maximo) {
    const iso = d.toISOString().slice(0, 10);
    if (iso > hasta) break;
    dias.push(iso);
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return dias;
}

/**
 * Sorteo de grupos: mezcla los equipos y los reparte uno a uno (A, B, C, A,
 * B, C…) para que los grupos queden del mismo tamaño o con uno de diferencia.
 */
export function sortearGrupos(
  ids: number[],
  cuantos: number,
  azar: () => number = Math.random,
): Record<number, string> {
  const mezcla = [...ids];
  for (let i = mezcla.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [mezcla[i], mezcla[j]] = [mezcla[j], mezcla[i]];
  }
  const n = Math.max(1, Math.min(cuantos, LETRAS_GRUPO.length));
  return Object.fromEntries(mezcla.map((id, i) => [id, LETRAS_GRUPO[i % n]]));
}

/** Partidos de un grupo de n equipos, todos contra todos. */
export function partidosDeGrupo(n: number): number {
  return (n * (n - 1)) / 2;
}

/** Grupos con un solo equipo: así no se puede armar el todos contra todos. */
export function gruposSolos(grupos: Record<number, string>): string[] {
  const cuenta: Record<string, number> = {};
  for (const g of Object.values(grupos)) cuenta[g] = (cuenta[g] ?? 0) + 1;
  return Object.keys(cuenta)
    .filter((g) => cuenta[g] === 1)
    .sort();
}

/**
 * Horas de inicio de los partidos de un día según los ajustes del fixture
 * ("08:00", cada 80 min, hasta "18:00"): los huecos del calendario editable.
 */
export function horariosDelDia(inicio: string, fin: string, cadaMinutos: number): string[] {
  const re = /^\d{2}:\d{2}/;
  if (!re.test(inicio) || !re.test(fin) || !(cadaMinutos > 0)) return [];
  const aMin = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const horas: string[] = [];
  for (let t = aMin(inicio); t <= aMin(fin) && horas.length < 30; t += cadaMinutos) {
    horas.push(`${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`);
  }
  return horas;
}
