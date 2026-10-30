/**
 * Estado de "instalar la app" (PWA).
 *
 * Chrome dispara `beforeinstallprompt` UNA vez y puede hacerlo antes de que
 * React monte el componente que lo usa. Por eso se escucha acá, al cargar el
 * módulo, y los componentes se suscriben.
 */

export interface EventoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let pendiente: EventoInstalar | null = null;
let instalada = false;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    // Sin esto Chrome muestra su propia mini barra, y no se puede elegir cuándo.
    e.preventDefault();
    pendiente = e as EventoInstalar;
    avisar();
  });
  window.addEventListener("appinstalled", () => {
    pendiente = null;
    instalada = true;
    avisar();
  });
}

export function suscribir(fn: () => void): () => void {
  oyentes.add(fn);
  return () => oyentes.delete(fn);
}

export const puedeInstalar = () => pendiente !== null;
export const recienInstalada = () => instalada;

/** Abre el diálogo nativo de instalación. Devuelve true si la aceptó. */
export async function instalar(): Promise<boolean> {
  const e = pendiente;
  if (!e) return false;
  pendiente = null; // el evento solo sirve una vez
  avisar();
  await e.prompt();
  const { outcome } = await e.userChoice;
  return outcome === "accepted";
}

/** Ya se está usando como app instalada (abierta desde el ícono). */
export function esModoApp(): boolean {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    nav.standalone === true
  );
}

/**
 * iPhone/iPad: Safari no tiene botón de instalar; se agrega a mano desde
 * Compartir. El iPad moderno se presenta como Mac, por eso el chequeo táctil.
 */
export function esIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return (
    /iphone|ipad|ipod/i.test(ua) ||
    (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
  );
}

// Para los tests: estado limpio.
export function _reiniciar() {
  pendiente = null;
  instalada = false;
  avisar();
}
