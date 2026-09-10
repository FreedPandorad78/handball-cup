import axios from "axios";
import { eventosApi, type EventoInput } from "../api/eventosApi";
import { tiemposMuertosApi } from "../api/partidosApi";
import type { Evento, TiempoMuerto } from "../api/types";

/**
 * Cola de envíos pendientes de la planilla.
 *
 * En la cancha la señal se cae. Antes, un registro que fallaba mostraba un
 * toast rojo y el gol se perdía: no quedaba en ningún lado y el planillero
 * tenía que acordarse de volver a anotarlo. Ahora lo que no se pudo enviar
 * queda guardado en localStorage y se reintenta solo — al volver la conexión,
 * cada 15 s, o cuando el planillero toca "Reintentar".
 *
 * Cada envío lleva un `client_event_id` propio, así que reintentar es seguro:
 * si el servidor ya lo había recibido (la respuesta fue la que se perdió),
 * devuelve el evento guardado en vez de duplicar el gol.
 */

export type TipoEnvio = "EVENTO" | "TIEMPO_MUERTO";

export interface TiempoMuertoInput {
  partido_id: number;
  equipo_id: number;
  minuto: number;
  client_event_id?: string;
}

export interface Envio {
  /** Es también el client_event_id que viaja al backend. */
  id: string;
  tipo: TipoEnvio;
  payload: EventoInput | TiempoMuertoInput;
  intentos: number;
  creadoEn: number;
  /** Último error, para poder explicarle al planillero qué pasó. */
  error?: string;
  /**
   * El servidor rechazó el envío por su contenido (422/409), no por la red.
   * Reintentarlo daría siempre el mismo resultado, así que queda detenido
   * esperando que el planillero lo descarte a mano.
   */
  rechazado?: boolean;
}

const PREFIJO = "mhc_cola_";

function clave(partidoId: number) {
  return `${PREFIJO}${partidoId}`;
}

export function nuevoId(): string {
  // randomUUID no existe en contextos no seguros (http:// en la red local).
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function leerCola(partidoId: number): Envio[] {
  try {
    const raw = localStorage.getItem(clave(partidoId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as Envio[]) : [];
  } catch {
    // Un localStorage corrupto o deshabilitado no puede tumbar la planilla.
    return [];
  }
}

function escribirCola(partidoId: number, cola: Envio[]) {
  try {
    localStorage.setItem(clave(partidoId), JSON.stringify(cola));
  } catch {
    /* modo privado o cuota llena: seguimos en memoria */
  }
}

export function encolar(
  partidoId: number,
  envio: Omit<Envio, "intentos" | "creadoEn">,
): Envio[] {
  const cola = [...leerCola(partidoId), { ...envio, intentos: 0, creadoEn: Date.now() }];
  escribirCola(partidoId, cola);
  return cola;
}

export function quitarDeCola(partidoId: number, id: string): Envio[] {
  const cola = leerCola(partidoId).filter((e) => e.id !== id);
  escribirCola(partidoId, cola);
  return cola;
}

export function limpiarCola(partidoId: number) {
  try {
    localStorage.removeItem(clave(partidoId));
  } catch {
    /* nada que limpiar */
  }
}

/** Un fallo de red o del servidor: vale la pena reintentarlo tal cual. */
export function esFalloTemporal(err: unknown): boolean {
  if (!axios.isAxiosError(err)) return false;
  // Sin respuesta = no llegó al servidor (offline, DNS, timeout).
  if (!err.response) return true;
  const status = err.response.status;
  // 5xx: el servidor está caído o dormido (Render suspende el servicio).
  // 401: el token venció; el envío espera a que el planillero vuelva a entrar.
  return status >= 500 || status === 401;
}

export interface ResultadoEnvio {
  envio: Envio;
  ok: boolean;
  /** Lo que devolvió el backend cuando el envío salió bien. */
  evento?: Evento;
  tiempoMuerto?: TiempoMuerto;
  error?: string;
  /** true si hay que dejar de intentar con el resto (seguimos sin red). */
  cortar?: boolean;
}

async function enviarUno(envio: Envio): Promise<ResultadoEnvio> {
  if (envio.tipo === "EVENTO") {
    const res = await eventosApi.create(envio.payload as EventoInput);
    return { envio, ok: true, evento: res.evento };
  }
  const tm = await tiemposMuertosApi.create(envio.payload as TiempoMuertoInput);
  return { envio, ok: true, tiempoMuerto: tm };
}

/**
 * Intenta enviar todo lo pendiente, en orden. Se detiene ante el primer fallo
 * temporal: si no hay red, insistir con los siguientes solo gasta batería, y
 * mantener el orden importa (los goles se numeran como llegan).
 */
export async function procesarCola(
  partidoId: number,
  onResultado?: (r: ResultadoEnvio) => void,
): Promise<Envio[]> {
  for (const envio of leerCola(partidoId)) {
    if (envio.rechazado) continue;

    try {
      const resultado = await enviarUno(envio);
      quitarDeCola(partidoId, envio.id);
      onResultado?.(resultado);
    } catch (err) {
      const temporal = esFalloTemporal(err);
      const mensaje = axios.isAxiosError(err)
        ? (err.response?.data as { error?: { message?: string } } | undefined)?.error
            ?.message ?? err.message
        : String(err);

      const cola = leerCola(partidoId).map((e) =>
        e.id === envio.id
          ? { ...e, intentos: e.intentos + 1, error: mensaje, rechazado: !temporal }
          : e,
      );
      escribirCola(partidoId, cola);
      onResultado?.({ envio, ok: false, error: mensaje, cortar: temporal });

      if (temporal) break;
    }
  }
  return leerCola(partidoId);
}
