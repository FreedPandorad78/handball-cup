import { client, unwrap } from "./client";
import type { Categoria, Goleador, PosicionFila, ResumenTorneo } from "./types";

export const estadisticasApi = {
  async goleadores(
    categoria?: Categoria,
    limit = 10,
    grupo?: string,
  ): Promise<Goleador[]> {
    const params: Record<string, string | number> = { limit };
    if (categoria) params.categoria = categoria;
    if (grupo) params.grupo = grupo;
    const res = await client.get<{ data: Goleador[] }>(
      "/estadisticas/goleadores",
      { params },
    );
    return unwrap(res.data);
  },

  async posiciones(categoria?: Categoria, grupo?: string): Promise<PosicionFila[]> {
    const params: Record<string, string> = {};
    if (categoria) params.categoria = categoria;
    if (grupo) params.grupo = grupo;
    const res = await client.get<{ data: PosicionFila[] }>(
      "/estadisticas/posiciones",
      { params },
    );
    return unwrap(res.data);
  },

  /** Cifras de cabecera de la portada, agregadas en el servidor. */
  async resumen(): Promise<ResumenTorneo> {
    const res = await client.get<{ data: ResumenTorneo }>(
      "/estadisticas/resumen",
    );
    return unwrap(res.data);
  },
};
