export type Categoria =
  | "CADETE_MASCULINO"
  | "CADETE_FEMENINO"
  | "INFANTIL_MASCULINO";

export type EstadoPartido = "PROGRAMADO" | "EN_CURSO" | "FINALIZADO";

export type TipoEvento = "GOL" | "TARJETA_AMARILLA" | "TARJETA_ROJA";

export const CATEGORIAS: Categoria[] = [
  "CADETE_MASCULINO",
  "CADETE_FEMENINO",
  "INFANTIL_MASCULINO",
];

export const ESTADOS: EstadoPartido[] = [
  "PROGRAMADO",
  "EN_CURSO",
  "FINALIZADO",
];

export const CATEGORIA_LABEL: Record<Categoria, string> = {
  CADETE_MASCULINO: "Cadete Masculino",
  CADETE_FEMENINO: "Cadete Femenino",
  INFANTIL_MASCULINO: "Infantil Masculino",
};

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
  goles_local: number;
  goles_visitante: number;
  categoria: Categoria;
  fase: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface Evento {
  id: number;
  partido_id: number;
  jugador_id: number | null;
  equipo_id: number;
  tipo: TipoEvento;
  minuto: number;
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
