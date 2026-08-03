import { client, unwrap } from "./client";
import type { Categoria, Equipo } from "./types";

export interface EquipoInput {
  nombre: string;
  categoria: Categoria;
  logo_url?: string | null;
  grupo?: string;
  anio_edicion?: number | null;
}

export const equiposApi = {
  async list(categoria?: Categoria, grupo?: string): Promise<Equipo[]> {
    const params: Record<string, string> = {};
    if (categoria) params.categoria = categoria;
    if (grupo) params.grupo = grupo;
    const res = await client.get<{ data: Equipo[] }>("/equipos", { params });
    return unwrap(res.data);
  },

  async get(id: number): Promise<Equipo> {
    const res = await client.get<{ data: Equipo }>(`/equipos/${id}`);
    return unwrap(res.data);
  },

  async create(input: EquipoInput): Promise<Equipo> {
    const res = await client.post<{ data: Equipo }>("/equipos", input);
    return unwrap(res.data);
  },

  async update(id: number, input: Partial<EquipoInput>): Promise<Equipo> {
    const res = await client.put<{ data: Equipo }>(`/equipos/${id}`, input);
    return unwrap(res.data);
  },

  async remove(id: number): Promise<void> {
    await client.delete(`/equipos/${id}`);
  },
};
