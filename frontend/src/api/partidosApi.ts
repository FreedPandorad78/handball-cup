import { client, unwrap } from "./client";
import type { EstadoVerificacion, Jugador,
  Categoria,
  EstadoPartido,
  Evento,
  Partido,
  PartidoDetalle,
  TiempoMuerto,
} from "./types";

export interface Acta {
  partido: Partido;
  eventos: Evento[];
  tiempos_muertos: TiempoMuerto[];
}

export interface PartidoInput {
  equipo_local_id: number;
  equipo_visitante_id: number;
  fecha: string;
  hora: string;
  cancha: string;
  categoria: Categoria;
  grupo: string;
  fase: string;
  /** Minutos de cada tiempo (5 a 45). Si no se manda, el partido queda con 30. */
  duracion_tiempo?: number;
  estado?: EstadoPartido;
}

export interface PartidoFiltros {
  categoria?: Categoria;
  grupo?: string;
  estado?: EstadoPartido;
  fecha?: string;
  /** Solo los partidos donde el planillero autenticado está en la mesa. */
  mios?: boolean;
}

export const partidosApi = {
  async list(filtros: PartidoFiltros = {}): Promise<Partido[]> {
    const { mios, ...resto } = filtros;
    const res = await client.get<{ data: Partido[] }>("/partidos", {
      params: mios ? { ...resto, mios: 1 } : resto,
    });
    return unwrap(res.data);
  },

  async get(id: number): Promise<Partido> {
    const res = await client.get<{ data: Partido }>(`/partidos/${id}`);
    return unwrap(res.data);
  },

  async create(input: PartidoInput): Promise<Partido> {
    const res = await client.post<{ data: Partido }>("/partidos", input);
    return unwrap(res.data);
  },

  async update(id: number, input: Partial<PartidoInput>): Promise<Partido> {
    const res = await client.put<{ data: Partido }>(`/partidos/${id}`, input);
    return unwrap(res.data);
  },

  async remove(id: number): Promise<void> {
    await client.delete(`/partidos/${id}`);
  },

  // Flujo de estado / cronómetro del acta.
  /** La mesa pone o corrige números de camiseta de los jugadores del partido. */
  async camisetas(id: number, jugadores: { id: number; numero_camiseta: number | null }[]): Promise<Jugador[]> {
    const res = await client.put<{ data: Jugador[] }>(`/partidos/${id}/camisetas`, { jugadores });
    return unwrap(res.data);
  },

  async iniciar(id: number): Promise<Partido> {
    const res = await client.post<{ data: Partido }>(`/partidos/${id}/iniciar`);
    return unwrap(res.data);
  },

  /** Reabre un acta finalizada para corregirla. Solo ADMIN. */
  /** Actas cerradas y las reabiertas en corrección, para Estadísticas. */
  async paraVerificar(): Promise<Partido[]> {
    const res = await client.get<{ data: Partido[] }>("/partidos/verificacion");
    return unwrap(res.data);
  },

  async verificar(id: number, estado: EstadoVerificacion, nota?: string): Promise<Partido> {
    const res = await client.post<{ data: Partido }>(`/partidos/${id}/verificacion`, { estado, nota });
    return unwrap(res.data);
  },

  async reabrir(id: number, motivo: string): Promise<Partido> {
    const res = await client.post<{ data: Partido }>(
      `/partidos/${id}/reabrir`,
      { motivo },
    );
    return unwrap(res.data);
  },

  async finPrimerTiempo(id: number): Promise<Partido> {
    const res = await client.post<{ data: Partido }>(
      `/partidos/${id}/fin-primer-tiempo`,
    );
    return unwrap(res.data);
  },

  async iniciarSegundoTiempo(id: number): Promise<Partido> {
    const res = await client.post<{ data: Partido }>(
      `/partidos/${id}/iniciar-segundo-tiempo`,
    );
    return unwrap(res.data);
  },

  /**
   * Cierra el acta. `planilleroNombre` solo hace falta en partidos sin mesa
   * asignada: cuando la hay, el backend firma con los dos planilleros.
   */
  async finalizar(
    id: number,
    planilleroNombre?: string,
    observaciones?: string,
    mvpJugadorId?: number,
    lanzamientos7m?: { local: number; visitante: number },
  ): Promise<Partido> {
    const res = await client.post<{ data: Partido }>(
      `/partidos/${id}/finalizar`,
      {
        planillero_nombre: planilleroNombre,
        observaciones,
        mvp_jugador_id: mvpJugadorId,
        lanzamientos_7m: lanzamientos7m,
      },
    );
    return unwrap(res.data);
  },

  /**
   * Acta del partido.
   *
   * `incluirEliminados` agrega los eventos borrados, con el rastro de quién
   * los anotó y quién los quitó. El backend lo acepta solo para ADMIN: a un
   * planillero se lo ignora y recibe el acta normal.
   */
  async acta(
    id: number,
    { incluirEliminados = false }: { incluirEliminados?: boolean } = {},
  ): Promise<Acta> {
    const res = await client.get<{ data: Acta }>(`/partidos/${id}/acta`, {
      params: incluirEliminados ? { incluir_eliminados: 1 } : undefined,
    });
    return unwrap(res.data);
  },

  async detalle(id: number): Promise<PartidoDetalle> {
    const res = await client.get<{ data: PartidoDetalle }>(
      `/partidos/${id}/detalle`,
    );
    return unwrap(res.data);
  },
};

export const tiemposMuertosApi = {
  async create(input: {
    partido_id: number;
    equipo_id: number;
    minuto: number;
    client_event_id?: string;
  }): Promise<TiempoMuerto> {
    const res = await client.post<{ data: TiempoMuerto }>(
      "/tiempos-muertos",
      input,
    );
    return unwrap(res.data);
  },

  /** Quita uno anotado por error (partido en juego o acta reabierta). */
  async remove(id: number): Promise<void> {
    await client.delete(`/tiempos-muertos/${id}`);
  },
};
