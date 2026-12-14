import { client, unwrap } from "./client";
import type { Arbitro, Partido } from "./types";

export const arbitrosApi = {
  async list(): Promise<Arbitro[]> {
    const res = await client.get<{ data: Arbitro[] }>("/arbitros");
    return unwrap(res.data);
  },

  async crear(nombre: string): Promise<Arbitro> {
    const res = await client.post<{ data: Arbitro }>("/arbitros", { nombre });
    return unwrap(res.data);
  },

  async actualizar(id: number, cambios: { nombre?: string; activo?: boolean }): Promise<Arbitro> {
    const res = await client.put<{ data: Arbitro }>(`/arbitros/${id}`, cambios);
    return unwrap(res.data);
  },

  async borrar(id: number): Promise<void> {
    await client.delete(`/arbitros/${id}`);
  },

  /** Los 2 árbitros escritos en la planilla: reutiliza o crea por nombre. */
  async asignarPorNombre(partidoId: number, nombres: string[]): Promise<Partido> {
    const res = await client.post<{ data: Partido }>(`/partidos/${partidoId}/arbitros`, { nombres });
    return unwrap(res.data);
  },

  async asignar(partidoId: number, arbitroIds: number[]): Promise<Partido> {
    const res = await client.post<{ data: Partido }>(
      `/partidos/${partidoId}/arbitros`,
      { arbitro_ids: arbitroIds },
    );
    return unwrap(res.data);
  },
};
