import { client, unwrap } from "./client";
import type { Arbitro, Partido } from "./types";

export const arbitrosApi = {
  async list(): Promise<Arbitro[]> {
    const res = await client.get<{ data: Arbitro[] }>("/arbitros");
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
