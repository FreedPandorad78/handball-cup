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

/** "YYYY-MM-DD" → "9 ago". Para el celular, donde el año no cabe y se sobreentiende. */
export function formatFechaSinAnio(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MESES[m - 1]}`;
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

/**
 * Formatea un instante ISO con zona ("2026-09-22T22:22:26+00:00") a
 * "22 sep 2026, 17:22" en la hora local de quien mira.
 *
 * A diferencia de formatFecha, acá SÍ se quiere la conversión de zona: el
 * backend guarda en UTC y el organizador necesita leer la hora de cancha.
 */
export function formatFechaHora(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}, ${hh}:${mm}`;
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

const CREMA = "#f5f4f0";
const NAVY = "#0f1923";

/** Luminancia relativa (WCAG 2.x), o null si el hex no es de 6 dígitos. */
function luminancia(hex: string): number | null {
  const h = hex.replace("#", "");
  if (h.length !== 6) return null;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  if ([r, g, b].some(Number.isNaN)) return null;
  const canal = (c: number) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

/** Relación de contraste WCAG entre dos luminancias (1:1 a 21:1). */
function contraste(a: number, b: number): number {
  const [claro, oscuro] = a > b ? [a, b] : [b, a];
  return (claro + 0.05) / (oscuro + 0.05);
}

/**
 * Color de texto legible sobre un fondo dado.
 *
 * La paleta de equipos del backend mezcla tonos oscuros (#2a6f97) con otros
 * claros (#c8a84b, el dorado): un único color de texto fallaría en la mitad.
 *
 * Se eligen por CONTRASTE medido, no por un umbral de luminancia. Antes había
 * un `luz > 0.45` y la mitad de la paleta caía del lado equivocado: sobre el
 * dorado del torneo el texto salía crema, a 2.08:1, cuando con navy da 7.74:1
 * (WCAG AA pide 4.5:1). Comparar las dos opciones y quedarse con la mejor no
 * necesita calibrarse ni se rompe si mañana se agregan colores nuevos.
 */
export function textoSobre(fondo: string): string {
  const luz = luminancia(fondo);
  if (luz === null) return CREMA;
  const lumCrema = luminancia(CREMA) as number;
  const lumNavy = luminancia(NAVY) as number;
  return contraste(luz, lumNavy) > contraste(luz, lumCrema) ? NAVY : CREMA;
}

/**
 * Largo de la palabra más larga de un nombre. Sirve para achicar la letra de
 * nombres como «GIMNASIO INTERNACIONAL» en el celular, en vez de partirlos a
 * mitad de palabra.
 */
export function palabraMasLarga(nombre: string): number {
  return Math.max(0, ...nombre.split(/\s+/).map((p) => p.length));
}

/**
 * Número de camiseta para mostrar: el jugador puede no tener todavía (en
 * balonmano el número cambia y se pone después), y entonces va «s/n».
 */
export function camiseta(numero: number | null | undefined): string {
  return numero == null ? "s/n" : String(numero);
}

/** Para ordenar por camiseta con los «s/n» al final. */
export function compararCamiseta(a: number | null | undefined, b: number | null | undefined): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return a - b;
}

/** Hoy en la hora del celular, como "YYYY-MM-DD" (toISOString usaría UTC: de noche en Colombia ya sería mañana). */
export function hoyLocal(ahora: Date = new Date()): string {
  const m = String(ahora.getMonth() + 1).padStart(2, "0");
  const d = String(ahora.getDate()).padStart(2, "0");
  return `${ahora.getFullYear()}-${m}-${d}`;
}

/** Días enteros entre dos fechas "YYYY-MM-DD" (b - a). */
export function diasEntre(a: string, b: string): number {
  const [ya, ma, da] = a.split("-").map(Number);
  const [yb, mb, db] = b.split("-").map(Number);
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86_400_000);
}
