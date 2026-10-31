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
