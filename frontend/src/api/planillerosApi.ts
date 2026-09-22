import { client, unwrap } from "./client";
import type { Partido, RolMesa } from "./types";

export interface Planillero {
  id: number;
  nombre: string;
  username: string;
  activo: boolean;
  rol: "PLANILLERO";
  created_at: string | null;
}

export interface PlanilleroInput {
  nombre: string;
  username: string;
  password?: string;
  activo?: boolean;
}

export const planillerosApi = {
  async list(): Promise<Planillero[]> {
    const res = await client.get<{ data: Planillero[] }>("/planilleros");
    return unwrap(res.data);
  },
  async create(input: PlanilleroInput): Promise<Planillero> {
    const res = await client.post<{ data: Planillero }>("/planilleros", input);
    return unwrap(res.data);
  },
  async update(id: number, input: Partial<PlanilleroInput>): Promise<Planillero> {
    const res = await client.put<{ data: Planillero }>(`/planilleros/${id}`, input);
    return unwrap(res.data);
  },
  async remove(id: number): Promise<void> {
    await client.delete(`/planilleros/${id}`);
  },

  /** Define la mesa de un partido: 1 anotador + 1 cronometrista. Solo ADMIN. */
  async asignarMesa(
    partidoId: number,
    mesa: { planillero_id: number; rol: RolMesa }[],
  ): Promise<Partido> {
    const res = await client.post<{ data: Partido }>(
      `/partidos/${partidoId}/planilleros`,
      { planilleros: mesa },
    );
    return unwrap(res.data);
  },
};
