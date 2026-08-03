import { client, unwrap } from "./client";
import type { Categoria, GaleriaFoto } from "./types";

export interface GaleriaInput {
  anio: number;
  titulo: string;
  image_url: string;
  descripcion?: string | null;
  categoria?: Categoria | null;
}

export interface GaleriaFiltros {
  anio?: number;
  categoria?: Categoria;
}

export const galeriaApi = {
  async list(filtros: GaleriaFiltros = {}): Promise<GaleriaFoto[]> {
    const res = await client.get<{ data: GaleriaFoto[] }>("/galeria", {
      params: filtros,
    });
    return unwrap(res.data);
  },

  async anios(): Promise<number[]> {
    const res = await client.get<{ data: number[] }>("/galeria/anios");
    return unwrap(res.data);
  },

  async create(input: GaleriaInput): Promise<GaleriaFoto> {
    const res = await client.post<{ data: GaleriaFoto }>("/galeria", input);
    return unwrap(res.data);
  },

  async update(id: number, input: Partial<GaleriaInput>): Promise<GaleriaFoto> {
    const res = await client.put<{ data: GaleriaFoto }>(`/galeria/${id}`, input);
    return unwrap(res.data);
  },

  async remove(id: number): Promise<void> {
    await client.delete(`/galeria/${id}`);
  },
};
