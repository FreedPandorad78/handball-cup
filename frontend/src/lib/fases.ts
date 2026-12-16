/**
 * Fases del torneo. El valor es lo que se guarda en `partido.fase`; la tabla de
 * posiciones del backend solo cuenta la fase de grupos
 * (backend/app/utils/fases.py).
 */
export const FASES = [
  { value: "GRUPOS", label: "Fase de grupos" },
  { value: "OCTAVOS", label: "Octavos de final" },
  { value: "CUARTOS", label: "Cuartos de final" },
  { value: "SEMIFINAL", label: "Semifinal" },
  { value: "TERCER_PUESTO", label: "Tercer puesto" },
  { value: "QUINTO_PUESTO", label: "Quinto puesto" },
  { value: "FINAL", label: "Final" },
] as const;

const LABEL: Record<string, string> = Object.fromEntries(
  FASES.map((f) => [f.value, f.label]),
);

/** Nombre para mostrar. Una fase escrita a mano antes del selector sale tal cual. */
export function faseLabel(fase: string | null | undefined): string {
  if (!fase) return "";
  return LABEL[fase.trim().toUpperCase()] ?? fase;
}

/**
 * Opciones del selector. Si el partido trae una fase vieja que no está en la
 * lista (p. ej. «Clasificación» de la semilla), se agrega para no perderla al
 * editar.
 */
export function opcionesFase(actual: string): { value: string; label: string }[] {
  const opciones: { value: string; label: string }[] = FASES.map((f) => ({ ...f }));
  if (actual && !LABEL[actual]) opciones.push({ value: actual, label: actual });
  return opciones;
}

/**
 * Grupo de los partidos de la fase final (semis, final…): enfrentan equipos
 * de grupos distintos (A1 vs B2), así que no son de ningún grupo. Igual que
 * GRUPO_FASE_FINAL en el backend (app/utils/fases.py).
 */
export const GRUPO_FASE_FINAL = "FF";

const NOMBRES_GRUPOS = new Set([
  "GRUPOS", "GRUPO", "FASE DE GRUPOS", "FASE GRUPOS", "CLASIFICACION", "FASE DE CLASIFICACION",
  "CLASIFICATORIA", "CLASIFICATORIO",
]);

/** Igual que es_fase_de_grupos del backend: sin fase cuenta como de grupos. */
export function esFaseDeGrupos(fase: string | null | undefined): boolean {
  if (!fase || !fase.trim()) return true;
  const normal = fase
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/_/g, " ")
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
  return NOMBRES_GRUPOS.has(normal);
}

/**
 * Minutos de una exclusión según la fase (reglamento del torneo, punto 16):
 * 1 en la fase de grupos y 2 en la fase final, como dice la IHF.
 */
export function minutosExclusion(fase: string | null | undefined): 1 | 2 {
  return esFaseDeGrupos(fase) ? 1 : 2;
}

/** «Grupo A», o «Fase final» para los partidos de eliminación. */
export function etiquetaGrupo(grupo: string): string {
  return grupo === GRUPO_FASE_FINAL ? "Fase final" : `Grupo ${grupo}`;
}


/**
 * Qué le falta por cargar a la fase final de una categoría, para mostrarlo en
 * el fixture como «por definir» mientras termina la fase de grupos. Null
 * cuando ya está la final.
 */
export function faseFinalPendiente(
  partidos: { fase: string | null }[],
): { titulo: string; detalle: string } | null {
  const fases = new Set(partidos.map((p) => (p.fase ?? "").trim().toUpperCase()));
  if (fases.has("FINAL")) return null;
  const hayEliminacion = partidos.some((p) => !esFaseDeGrupos(p.fase));
  return hayEliminacion
    ? {
        titulo: "Final y tercer puesto",
        detalle: "Por definir: se juegan el sábado 19 de diciembre, cuando terminen las semifinales.",
      }
    : {
        titulo: "Semifinales y finales",
        detalle:
          "Por definir: los cruces se conocen al terminar la fase de grupos. Se juegan el viernes 18 y el sábado 19 de diciembre.",
      };
}
