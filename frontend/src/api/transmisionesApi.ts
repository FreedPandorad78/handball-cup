import { client, unwrap } from "./client";
import type { Transmision } from "./types";

export interface TransmisionInput {
  titulo: string;
  /** Cualquier link de YouTube; el backend extrae el código del video. */
  url: string;
  en_vivo?: boolean;
}

export const transmisionesApi = {
  /** En vivo primero; después de la más nueva a la más vieja. */
  async list(): Promise<Transmision[]> {
    const res = await client.get<{ data: Transmision[] }>("/transmisiones");
    return unwrap(res.data);
  },

  async create(input: TransmisionInput): Promise<Transmision> {
    const res = await client.post<{ data: Transmision }>("/transmisiones", input);
    return unwrap(res.data);
  },

  async update(id: number, input: Partial<TransmisionInput>): Promise<Transmision> {
    const res = await client.put<{ data: Transmision }>(`/transmisiones/${id}`, input);
    return unwrap(res.data);
  },

  async remove(id: number): Promise<void> {
    await client.delete(`/transmisiones/${id}`);
  },
};
