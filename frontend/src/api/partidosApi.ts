import { client, unwrap } from "./client";
import type { Categoria, EstadoPartido, Partido } from "./types";

export interface PartidoInput {
  equipo_local_id: number;
  equipo_visitante_id: number;
  fecha: string;
  hora: string;
  cancha: string;
  categoria: Categoria;
  fase: string;
  estado?: EstadoPartido;
}

export interface PartidoFiltros {
  categoria?: Categoria;
  estado?: EstadoPartido;
  fecha?: string;
}

export const partidosApi = {
  async list(filtros: PartidoFiltros = {}): Promise<Partido[]> {
    const res = await client.get<{ data: Partido[] }>("/partidos", {
      params: filtros,
    });
    return unwrap(res.data);
  },

  async get(id: number): Promise<Partido> {
    const res = await client.get<{ data: Partido }>(`/partidos/${id}`);
    return unwrap(res.data);
  },

  async create(input: PartidoInput): Promise<Partido> {
    const res = await client.post<{ data: Partido }>("/partidos", input);
    return unwrap(res.data);
  },

  async update(id: number, input: Partial<PartidoInput>): Promise<Partido> {
    const res = await client.put<{ data: Partido }>(`/partidos/${id}`, input);
    return unwrap(res.data);
  },

  async remove(id: number): Promise<void> {
    await client.delete(`/partidos/${id}`);
  },
};
