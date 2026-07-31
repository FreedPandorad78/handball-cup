const MESES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

/** Formatea "YYYY-MM-DD" a "10 ago 2026" sin problemas de zona horaria. */
export function formatFecha(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MESES[m - 1]} ${y}`;
}

/** Formatea "YYYY-MM-DD" a un encabezado legible: "Lunes 10 de agosto". */
export function formatFechaLarga(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const date = new Date(y, m - 1, d);
  const dia = date.toLocaleDateString("es", { weekday: "long" });
  const mes = date.toLocaleDateString("es", { month: "long" });
  const capital = dia.charAt(0).toUpperCase() + dia.slice(1);
  return `${capital} ${d} de ${mes}`;
}

/** Devuelve las iniciales de un nombre para usar como avatar de respaldo. */
export function iniciales(nombre: string): string {
  return nombre
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}
