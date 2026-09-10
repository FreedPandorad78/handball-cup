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

// Ante un 401 limpiamos el token; los componentes/AuthContext reaccionan.
client.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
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
