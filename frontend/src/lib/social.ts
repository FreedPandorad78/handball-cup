/** Configuración de redes y contacto, tomada de variables de entorno. */

export type SocialKey = "youtube" | "instagram" | "facebook" | "tiktok" | "twitter";

export interface Social {
  key: SocialKey;
  nombre: string;
  url: string;
  handle: string;
}

const env = import.meta.env;

function handleFromUrl(url: string): string {
  try {
    const path = new URL(url).pathname.replace(/\/+$/g, "").split("/").pop() ?? "";
    return path ? (path.startsWith("@") ? path : `@${path}`) : "";
  } catch {
    return "";
  }
}

/** Canal donde se transmite el torneo (lo pidió la organización, 16-dic-2026). */
export const CANAL_YOUTUBE = "https://www.youtube.com/@ClubDeportivoCorazonistadeMede";

const RAW: { key: SocialKey; nombre: string; url?: string }[] = [
  // Manda sobre VITE_YOUTUBE_URL (que apuntaba a otro canal); solo lo que se
  // guarde en el panel (Datos del torneo) lo reemplaza.
  { key: "youtube", nombre: "YouTube", url: CANAL_YOUTUBE },
  { key: "instagram", nombre: "Instagram", url: env.VITE_INSTAGRAM_URL },
  { key: "facebook", nombre: "Facebook", url: env.VITE_FACEBOOK_URL },
  { key: "tiktok", nombre: "TikTok", url: env.VITE_TIKTOK_URL },
  { key: "twitter", nombre: "X (Twitter)", url: env.VITE_TWITTER_URL },
];

/** Redes efectivamente configuradas (con URL). */
export const SOCIALS: Social[] = RAW.filter((s) => s.url).map((s) => ({
  key: s.key,
  nombre: s.nombre,
  url: s.url as string,
  handle: handleFromUrl(s.url as string),
}));

/**
 * Redes a partir de lo que se guardó en el panel: lo que esté ahí manda; lo
 * vacío cae a la variable de entorno de siempre.
 */
export function armarRedes(urls: Partial<Record<SocialKey, string | null>>): Social[] {
  return RAW.map((s) => ({ ...s, url: urls[s.key] || s.url }))
    .filter((s) => s.url)
    .map((s) => ({ key: s.key, nombre: s.nombre, url: s.url as string, handle: handleFromUrl(s.url as string) }));
}

/** Contacto de la ORGANIZACIÓN del torneo: inscripciones, prensa, resultados. */
export const CONTACTO = {
  email: env.VITE_EMAIL ?? "",
  whatsapp: env.VITE_WHATSAPP ?? "",
  ubicacion: env.VITE_UBICACION ?? "Medellín, Colombia",
};

/**
 * Contacto del DESARROLLADOR de la plataforma. Es un canal distinto al de la
 * organización: acá llegan fallas técnicas del sitio (no carga, un botón no
 * responde, un error en pantalla), no dudas del torneo.
 */
export const DESARROLLADOR = {
  nombre: env.VITE_DEV_NOMBRE ?? "David Orozco Reales",
  email: env.VITE_DEV_EMAIL ?? "",
  github: env.VITE_DEV_GITHUB ?? "",
  linkedin: env.VITE_DEV_LINKEDIN ?? "",
  whatsapp: env.VITE_DEV_WHATSAPP ?? "",
};

export const TESTER = {
  nombre: env.VITE_TESTER_NOMBRE ?? "Jose David Galvan Valencia",
};

/**
 * Enlace mailto para reportar una falla técnica, con el contexto ya cargado:
 * qué página, qué navegador y cuándo. Un reporte sin eso obliga a ir y volver
 * preguntando lo básico.
 */
export function mailtoSoporte(detalle?: string): string {
  if (!DESARROLLADOR.email) return "";
  const asunto = "[Medellín Handball Cup] Reporte de problema técnico";
  const cuerpo = [
    "Describe qué pasó (y qué esperabas que pasara):",
    "",
    detalle ?? "",
    "",
    "--- Datos técnicos (no borrar, ayudan a ubicar la falla) ---",
    `Página: ${typeof window !== "undefined" ? window.location.href : ""}`,
    `Navegador: ${typeof navigator !== "undefined" ? navigator.userAgent : ""}`,
    `Fecha: ${new Date().toISOString()}`,
  ].join("\n");
  return `mailto:${DESARROLLADOR.email}?subject=${encodeURIComponent(
    asunto,
  )}&body=${encodeURIComponent(cuerpo)}`;
}

