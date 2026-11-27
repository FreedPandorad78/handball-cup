import { client, unwrap } from "./client";
import type { Categoria, Jugador } from "./types";

export interface JugadorInput {
  nombre: string;
  numero_camiseta: number | null;
  equipo_id: number;
  foto_url?: string | null;
}

export interface JugadorFiltros {
  equipo_id?: number;
  categoria?: Categoria;
}

export const jugadoresApi = {
  async list(filtros: JugadorFiltros = {}): Promise<Jugador[]> {
    const res = await client.get<{ data: Jugador[] }>("/jugadores", {
      params: filtros,
    });
    return unwrap(res.data);
  },

  async get(id: number): Promise<Jugador> {
    const res = await client.get<{ data: Jugador }>(`/jugadores/${id}`);
    return unwrap(res.data);
  },

  async create(input: JugadorInput): Promise<Jugador> {
    const res = await client.post<{ data: Jugador }>("/jugadores", input);
    return unwrap(res.data);
  },

  async update(id: number, input: Partial<JugadorInput>): Promise<Jugador> {
    const res = await client.put<{ data: Jugador }>(`/jugadores/${id}`, input);
    return unwrap(res.data);
  },

  async remove(id: number): Promise<void> {
    await client.delete(`/jugadores/${id}`);
  },
};
