/**
 * Fuente única de verdad de las categorías del torneo.
 *
 * El backend usa enums internos (CADETE_MASCULINO, …) y aquí los mapeamos a los
 * nombres que ve el usuario. Todos los formularios, filtros, badges y tablas
 * deben consumir estas constantes/ayudas para garantizar consistencia total.
 */

export type Categoria =
  | "CADETE_MASCULINO"
  | "CADETE_FEMENINO"
  | "INFANTIL_MASCULINO"
  | "INFANTIL_FEMENINO";

/** Orden oficial de las categorías en toda la interfaz. */
export const CATEGORIAS: Categoria[] = [
  "CADETE_MASCULINO",
  "CADETE_FEMENINO",
  "INFANTIL_MASCULINO",
  "INFANTIL_FEMENINO",
];

/** Nombre visible de cada categoría (lo único que ve el usuario). */
export const CATEGORIA_LABEL: Record<Categoria, string> = {
  CADETE_MASCULINO: "Cadete Masculino",
  CADETE_FEMENINO: "Cadete Femenino",
  INFANTIL_MASCULINO: "Infantil Masculino",
  INFANTIL_FEMENINO: "Infantil Femenino",
};

/** Etiqueta amigable para una categoría (segura ante valores inesperados). */
export function categoriaLabel(categoria: Categoria | string): string {
  return CATEGORIA_LABEL[categoria as Categoria] ?? String(categoria);
}

/** Opciones {value,label} listas para <Select> o filtros. */
export function categoriaOptions(): { value: Categoria; label: string }[] {
  return CATEGORIAS.map((c) => ({ value: c, label: CATEGORIA_LABEL[c] }));
}
