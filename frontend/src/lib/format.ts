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

/**
 * Iniciales de un EQUIPO. Distinto de `iniciales()`, que es para personas.
 *
 * Con dos letras, los equipos del torneo chocaban entre sí: «CM» era
 * Corazonista MED_A, MED_B y MED_C a la vez; «CS» era Club Sabaneta y Colegio
 * San Ignacio; «PA» eran las dos Punta Arenas. El escudo, que debería orientar
 * de un vistazo, confundía.
 *
 * Con tres letras y tomando además la ÚLTIMA palabra (que suele ser la que
 * distingue: el sufijo A/B/C), quedan: CMA/CMB/CMC, CSA vs CSI, PAA vs PAB.
 */
export function inicialesEquipo(nombre: string): string {
  // El guion bajo separa tanto como el espacio: «MED_A» son dos partes.
  const partes = nombre.split(/[\s_\-]+/).filter(Boolean);
  if (partes.length === 0) return "?";

  const letra = (p: string, i = 0) => (p[i] ?? "").toUpperCase();

  if (partes.length === 1) return partes[0].slice(0, 3).toUpperCase();
  if (partes.length === 2) return letra(partes[0]) + partes[1].slice(0, 2).toUpperCase();
  return letra(partes[0]) + letra(partes[1]) + letra(partes[partes.length - 1]);
}

/**
 * Color de texto legible sobre un fondo dado.
 *
 * La paleta de equipos del backend mezcla tonos oscuros (#2a6f97) con otros
 * claros (#c8a84b, el dorado): un único color de texto fallaría en la mitad.
 */
export function textoSobre(fondo: string): string {
  const hex = fondo.replace("#", "");
  if (hex.length !== 6) return "#f5f4f0";
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  // Luminancia relativa (WCAG).
  const canal = (c: number) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  const luz = 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
  return luz > 0.45 ? "#0f1923" : "#f5f4f0";
}
