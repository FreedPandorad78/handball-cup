import axios, { AxiosError } from "axios";

const baseURL = import.meta.env.VITE_API_URL ?? "http://localhost:5000/api/v1";

export const TOKEN_KEY = "mhc_token";

export const client = axios.create({
  baseURL,
  headers: { "Content-Type": "application/json" },
  // Sin timeout, una petición hecha con la señal cayéndose queda colgada para
  // siempre y deja la planilla bloqueada esperándola. Con esto falla rápido y
  // el registro pasa a la cola de reintentos.
  timeout: 15000,
});

// Adjunta el JWT a cada request si existe.
client.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/** El AuthContext escucha esto para cerrar la sesión y volver al login. */
export const EVENTO_SESION_CAIDA = "mhc:sesion-caida";

// Ante un 401 limpiamos el token Y avisamos. Borrarlo del localStorage no
// alcanzaba: el estado de React seguía creyendo que había sesión, así que el
// planillero se quedaba mirando su panel mientras cada acción fallaba. Pasa
// cuando vence el token y también cuando el organizador desactiva a alguien,
// que ahora le corta la sesión en curso.
client.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      // El 401 de un login fallido no es una sesión caída: no hay ninguna.
      if (!error.config?.url?.includes("/auth/login")) {
        window.dispatchEvent(new CustomEvent(EVENTO_SESION_CAIDA));
      }
    }
    return Promise.reject(error);
  },
);

/** Extrae el payload `data` de las respuestas envueltas { success, data }. */
export function unwrap<T>(payload: { data: T }): T {
  return payload.data;
}

interface ApiErrorBody {
  error?: { message?: string; details?: Record<string, string> } | string;
  message?: string;
}

/** Devuelve un mensaje de error legible tolerando los distintos shapes del backend. */
export function getErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ApiErrorBody | undefined;
    if (body?.error && typeof body.error === "object") {
      const details = body.error.details;
      if (details) {
        const first = Object.values(details)[0];
        if (first) return first;
      }
      if (body.error.message) return body.error.message;
    }
    if (typeof body?.error === "string") return body.error;
    if (body?.message) return body.message;
    if (err.code === "ERR_NETWORK") {
      return "No se pudo conectar con el servidor. Revisa tu conexión.";
    }
    return err.message;
  }
  return "Ocurrió un error inesperado.";
}

/**
 * Los errores por campo del backend (`error.details`), para mostrarlos al lado
 * de cada campo del formulario. Vacío si el error no trae detalles.
 */
export function getErrorDetails(err: unknown): Record<string, string> {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ApiErrorBody | undefined;
    if (body?.error && typeof body.error === "object" && body.error.details) {
      const detalles: Record<string, string> = {};
      for (const [campo, valor] of Object.entries(body.error.details)) {
        if (typeof valor === "string") detalles[campo] = valor;
      }
      return detalles;
    }
  }
  return {};
}
