/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string;
  readonly VITE_YOUTUBE_URL?: string;
  readonly VITE_INSTAGRAM_URL?: string;
  readonly VITE_FACEBOOK_URL?: string;
  readonly VITE_TIKTOK_URL?: string;
  readonly VITE_TWITTER_URL?: string;
  readonly VITE_WHATSAPP?: string;
  readonly VITE_EMAIL?: string;
  readonly VITE_UBICACION?: string;
  // Contacto del desarrollador (canal técnico, distinto al del torneo)
  readonly VITE_DEV_NOMBRE?: string;
  readonly VITE_DEV_EMAIL?: string;
  readonly VITE_DEV_GITHUB?: string;
  readonly VITE_DEV_LINKEDIN?: string;
  readonly VITE_DEV_WHATSAPP?: string;
  readonly VITE_TESTER_NOMBRE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
