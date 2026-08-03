import { twMerge } from "tailwind-merge";

/**
 * Une clases de Tailwind resolviendo conflictos de forma determinista:
 * la última clase gana (p. ej. `className` sobreescribe a la variante base).
 */
export function cn(...classes: (string | false | null | undefined)[]): string {
  return twMerge(classes.filter(Boolean).join(" "));
}
