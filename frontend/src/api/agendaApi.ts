import { client, unwrap } from "./client";
import type { ActividadAgenda, TipoActividad } from "./types";

export interface ActividadInput {
  titulo: string;
  fecha: string;
  hora_inicio: string;
  hora_fin?: string | null;
  tipo: TipoActividad;
  descripcion?: string | null;
  ubicacion?: string | null;
  visible?: boolean;
}

export const agendaApi = {
  async listActividades(fecha?: string): Promise<ActividadAgenda[]> {
    const res = await client.get<{ data: ActividadAgenda[] }>(
      "/agenda/actividades",
      { params: fecha ? { fecha } : undefined },
    );
    return unwrap(res.data);
  },

  async create(input: ActividadInput): Promise<ActividadAgenda> {
    const res = await client.post<{ data: ActividadAgenda }>(
      "/agenda/actividades",
      input,
    );
    return unwrap(res.data);
  },

  async update(
    id: number,
    input: Partial<ActividadInput>,
  ): Promise<ActividadAgenda> {
    const res = await client.put<{ data: ActividadAgenda }>(
      `/agenda/actividades/${id}`,
      input,
    );
    return unwrap(res.data);
  },

  async remove(id: number): Promise<void> {
    await client.delete(`/agenda/actividades/${id}`);
  },
};
