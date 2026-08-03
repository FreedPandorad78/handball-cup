// Las categorías viven en un único lugar (lib/categories) y se reexportan aquí
// para no romper los imports existentes desde "api/types".
import {
  CATEGORIAS,
  CATEGORIA_LABEL,
  categoriaLabel,
  categoriaOptions,
  type Categoria,
} from "../lib/categories";

export { CATEGORIAS, CATEGORIA_LABEL, categoriaLabel, categoriaOptions };
export type { Categoria };

export type EstadoPartido = "PROGRAMADO" | "EN_CURSO" | "FINALIZADO";

export type TipoEvento = "GOL" | "TARJETA_AMARILLA" | "TARJETA_ROJA";

export const ESTADOS: EstadoPartido[] = [
  "PROGRAMADO",
  "EN_CURSO",
  "FINALIZADO",
];

export const ESTADO_LABEL: Record<EstadoPartido, string> = {
  PROGRAMADO: "Programado",
  EN_CURSO: "En vivo",
  FINALIZADO: "Finalizado",
};

export const TIPO_EVENTO_LABEL: Record<TipoEvento, string> = {
  GOL: "Gol",
  TARJETA_AMARILLA: "Tarjeta amarilla",
  TARJETA_ROJA: "Tarjeta roja",
};

export interface Equipo {
  id: number;
  nombre: string;
  logo_url: string | null;
  categoria: Categoria;
  created_at: string | null;
  updated_at: string | null;
}

export interface Jugador {
  id: number;
  nombre: string;
  numero_camiseta: number;
  foto_url: string | null;
  equipo_id: number;
  created_at: string | null;
  updated_at: string | null;
}

export type Tiempo = "PRIMER_TIEMPO" | "SEGUNDO_TIEMPO";

export interface Arbitro {
  id: number;
  nombre: string;
}

export interface Partido {
  id: number;
  equipo_local_id: number;
  equipo_visitante_id: number;
  equipo_local: Equipo | null;
  equipo_visitante: Equipo | null;
  fecha: string;
  hora: string;
  cancha: string | null;
  estado: EstadoPartido;
  // El backend oculta el marcador (null) al público hasta FINALIZADO.
  goles_local: number | null;
  goles_visitante: number | null;
  marcador_visible: boolean;
  categoria: Categoria;
  fase: string | null;
  duracion_tiempo: number;
  tiempo_actual: Tiempo | null;
  planillero_nombre: string | null;
  observaciones: string | null;
  arbitros: Arbitro[];
  created_at: string | null;
  updated_at: string | null;
}

export interface GoleadorPartido {
  jugador_id: number;
  nombre_jugador: string;
  equipo_id: number;
  goles: number;
}

export interface SancionDetalle extends Evento {
  nombre_jugador: string | null;
}

export interface PartidoDetalle {
  partido: Partido;
  disponible: boolean;
  eventos: Evento[];
  tiempos_muertos: TiempoMuerto[];
  goleadores: GoleadorPartido[];
  sanciones: SancionDetalle[];
}

export interface Evento {
  id: number;
  partido_id: number;
  jugador_id: number | null;
  equipo_id: number;
  tipo: TipoEvento;
  minuto: number;
  tiempo: Tiempo | null;
  orden_en_equipo: number | null;
  created_at: string | null;
}

export interface TiempoMuerto {
  id: number;
  partido_id: number;
  equipo_id: number;
  numero: number;
  minuto: number;
  created_at: string | null;
}

export interface GaleriaFoto {
  id: number;
  anio: number;
  titulo: string;
  descripcion: string | null;
  image_url: string;
  categoria: Categoria | null;
  created_at: string | null;
}

export interface Goleador {
  jugador_id: number;
  nombre_jugador: string;
  equipo_id: number;
  nombre_equipo: string;
  foto_url: string | null;
  categoria: Categoria;
  goles: number;
}

export interface PosicionFila {
  equipo_id: number;
  nombre_equipo: string;
  categoria: Categoria;
  PJ: number;
  PG: number;
  PE: number;
  PP: number;
  GF: number;
  GC: number;
  DG: number;
  PTS: number;
}
