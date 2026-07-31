import { client, unwrap } from "./client";
import type { Categoria, Goleador, PosicionFila } from "./types";

export const estadisticasApi = {
  async goleadores(categoria?: Categoria, limit = 10): Promise<Goleador[]> {
    const res = await client.get<{ data: Goleador[] }>(
      "/estadisticas/goleadores",
      { params: { categoria, limit } },
    );
    return unwrap(res.data);
  },

  async posiciones(categoria?: Categoria): Promise<PosicionFila[]> {
    const res = await client.get<{ data: PosicionFila[] }>(
      "/estadisticas/posiciones",
      { params: categoria ? { categoria } : undefined },
    );
    return unwrap(res.data);
  },
};
