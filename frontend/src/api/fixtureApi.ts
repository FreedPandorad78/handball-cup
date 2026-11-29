import { client, unwrap } from "./client";
import type { Categoria } from "../lib/categories";

export interface EquipoFixture {
  id: number;
  nombre: string;
  grupo: string;
}

export interface CategoriaFixture {
  categoria: Categoria;
  equipos: EquipoFixture[];
  /** Partidos de la fase de grupos que ya existen. */
  partidos_grupos: number;
  /** De esos, los que ya empezaron o tienen acta. */
  partidos_jugados: number;
}

export interface ConfigFixture {
  categorias: Categoria[];
  desde: string;
  hasta: string;
  dias_sin_partidos: string[];
  canchas: string[];
  hora_inicio: string;
  hora_fin: string;
  minutos_por_partido: number;
  duracion_tiempo: number;
}

interface Cruce {
  categoria: Categoria;
  grupo: string;
  jornada: number;
  local: { id: number; nombre: string };
  visitante: { id: number; nombre: string };
}

export interface PartidoPropuesto extends Cruce {
  fecha: string;
  hora: string;
  cancha: string;
}

export interface PlanFixture {
  errores: string[];
  avisos: string[];
  resumen: { categoria: Categoria; grupo: string; equipos: number; partidos: number; jornadas: number }[];
  partidos: PartidoPropuesto[];
  sin_lugar: Cruce[];
}

// Calcular el fixture de todas las categorías puede tardar un poco más.
const TIMEOUT_MS = 60_000;

export const fixtureApi = {
  async estado(): Promise<CategoriaFixture[]> {
    const res = await client.get<{ data: { categorias: CategoriaFixture[] } }>("/fixture");
    return unwrap(res.data).categorias;
  },

  async guardarGrupos(categoria: Categoria, grupos: Record<number, string>): Promise<CategoriaFixture[]> {
    const res = await client.put<{ data: { categorias: CategoriaFixture[] } }>("/fixture/grupos", {
      categoria,
      grupos: Object.entries(grupos).map(([id, grupo]) => ({ equipo_id: Number(id), grupo })),
    });
    return unwrap(res.data).categorias;
  },

  async previsualizar(config: ConfigFixture): Promise<PlanFixture> {
    const res = await client.post<{ data: PlanFixture }>("/fixture/previsualizar", config, {
      timeout: TIMEOUT_MS,
    });
    return unwrap(res.data);
  },

  async generar(config: ConfigFixture): Promise<{ creados: number }> {
    const res = await client.post<{ data: { creados: number } }>("/fixture/generar", config, {
      timeout: TIMEOUT_MS,
    });
    return unwrap(res.data);
  },

  /** Intercambia día, hora y cancha de dos partidos sin empezar (calendario editable). */
  async intercambiar(a: number, b: number): Promise<void> {
    await client.post("/fixture/intercambiar", { a, b });
  },

  async borrar(categoria: Categoria): Promise<{ borrados: number }> {
    const res = await client.delete<{ data: { borrados: number } }>("/fixture", {
      params: { categoria },
    });
    return unwrap(res.data);
  },
};
