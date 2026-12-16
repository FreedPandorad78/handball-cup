import type { Transmision } from "../api/types";

/**
 * Las dos canchas con transmisión fija. Cada una es una transmisión normal
 * cuyo título es el nombre de la cancha: el admin solo le va cambiando el link
 * partido a partido. Así no hace falta tocar la base de datos.
 */
export const COLISEOS = ["Coliseo Principal", "Coliseo Alterno"] as const;
export type Coliseo = (typeof COLISEOS)[number];

const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

/** La transmisión de esa cancha, si ya se creó (la más reciente si hay varias). */
export function transmisionDe(lista: Transmision[], coliseo: Coliseo): Transmision | undefined {
  const objetivo = normalizar(coliseo);
  return lista
    .filter((t) => normalizar(t.titulo) === objetivo)
    .sort((a, b) => b.id - a.id)[0];
}

export function esDeColiseo(t: Transmision): boolean {
  const titulo = normalizar(t.titulo);
  return COLISEOS.some((c) => normalizar(c) === titulo);
}
