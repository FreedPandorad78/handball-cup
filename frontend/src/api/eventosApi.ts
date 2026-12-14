import { client, unwrap } from "./client";
import type { Evento, Partido, Tiempo, TipoEvento } from "./types";

/** Lo que devuelve borrar o deshacer: si era la 3.ª exclusión, se va también su roja automática (o al revés). */
export interface EventoBorrado {
  deleted: number;
  deleted_tambien?: number | null;
  partido: Partido;
}

export interface EventoInput {
  partido_id: number;
  equipo_id: number;
  tipo: TipoEvento;
  minuto: number;
  jugador_id?: number | null;
  /** Clave de idempotencia: un reintento con la misma no duplica el evento. */
  client_event_id?: string;
  /** Mitad en que se tocó en la planilla (para registros que llegan tarde). */
  tiempo?: Tiempo;
}

export interface EventoCreado {
  evento: Evento;
  partido: Partido;
  descalificado?: boolean;
  /** true si el backend devolvió un evento ya guardado (reintento). */
  duplicado?: boolean;
}

export const eventosApi = {
  async listByPartido(partidoId: number): Promise<Evento[]> {
    const res = await client.get<{ data: Evento[] }>("/eventos", {
      params: { partido_id: partidoId },
    });
    return unwrap(res.data);
  },

  async create(input: EventoInput): Promise<EventoCreado> {
    const res = await client.post<{ data: EventoCreado }>("/eventos", input);
    return unwrap(res.data);
  },

  async remove(id: number): Promise<EventoBorrado> {
    const res = await client.delete<{ data: EventoBorrado }>(
      `/eventos/${id}`,
    );
    return unwrap(res.data);
  },

  async deshacer(
    partidoId: number,
  ): Promise<EventoBorrado> {
    const res = await client.post<{ data: EventoBorrado }>("/eventos/deshacer", { partido_id: partidoId });
    return unwrap(res.data);
  },
};
