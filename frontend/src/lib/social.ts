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

const RAW: { key: SocialKey; nombre: string; url?: string }[] = [
  { key: "youtube", nombre: "YouTube", url: env.VITE_YOUTUBE_URL },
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

export const CONTACTO = {
  email: env.VITE_EMAIL ?? "",
  whatsapp: env.VITE_WHATSAPP ?? "",
  ubicacion: env.VITE_UBICACION ?? "Medellín, Colombia",
};
