import { client, unwrap } from "./client";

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
};
