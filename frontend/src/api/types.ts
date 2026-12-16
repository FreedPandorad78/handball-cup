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

export type TipoEvento =
  | "GOL"
  | "TARJETA_AMARILLA"
  | "EXCLUSION_2MIN"
  | "TARJETA_ROJA";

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
  TARJETA_AMARILLA: "Amonestación",
  EXCLUSION_2MIN: "Exclusión",
  TARJETA_ROJA: "Descalificación",
};

export interface Equipo {
  id: number;
  nombre: string;
  logo_url: string | null;
  categoria: Categoria;
  grupo: string;
  anio_edicion: number | null;
  color?: string;
  created_at: string | null;
  updated_at: string | null;
}

export interface Jugador {
  id: number;
  nombre: string;
  numero_camiseta: number | null;
  foto_url: string | null;
  equipo_id: number;
  created_at: string | null;
  updated_at: string | null;
}

export type Tiempo = "PRIMER_TIEMPO" | "SEGUNDO_TIEMPO";

export interface Arbitro {
  id: number;
  nombre: string;
  /** Inactivo = ya no se ofrece para partidos nuevos (sigue en sus actas). */
  activo?: boolean;
  /** Partidos en los que pitó (solo en la lista de árbitros). */
  partidos?: number;
}

/** Los dos puestos de la mesa de control de un partido. */
export type RolMesa = "ANOTADOR" | "CRONOMETRISTA";

export const ROL_MESA_LABEL: Record<RolMesa, string> = {
  // Sin puestos (2026-11-29): el primero planilla y el segundo es su respaldo.
  // Los valores internos siguen siendo ANOTADOR / CRONOMETRISTA.
  ANOTADOR: "Planillero",
  CRONOMETRISTA: "Respaldo",
};

export interface PlanilleroAsignado {
  planillero_id: number;
  nombre: string | null;
  username: string | null;
  rol: RolMesa;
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
  /** Marcador al descanso. Null hasta que se cierra el primer tiempo. */
  goles_local_t1: number | null;
  goles_visitante_t1: number | null;
  categoria: Categoria;
  grupo: string;
  fase: string | null;
  duracion_tiempo: number;
  tiempo_actual: Tiempo | null;
  etapa: "PRIMER_TIEMPO" | "DESCANSO" | "SEGUNDO_TIEMPO" | "FINALIZADO";
  /** Minuto más alto registrable en la etapa actual (lo decide el backend). */
  minuto_maximo: number;
  /**
   * Minuto más bajo que la planilla deja elegir: en el 2do tiempo es la
   * duración de un tiempo (0 si el acta se reabrió para corregirla).
   */
  minuto_minimo: number;
  planillero_nombre: string | null;
  /** Mesa asignada al partido (vacía en los partidos anteriores a la mesa). */
  planilleros: PlanilleroAsignado[];
  observaciones: string | null;
  /** Jugador más valioso: lo elige la mesa al cerrar el acta. */
  mvp?: MvpPartido | null;
  /** Lanzamientos de 7 m tras un empate en la fase final (null si no hubo). */
  goles_7m_local?: number | null;
  goles_7m_visitante?: number | null;
  /** Revisión de Estadísticas contra la planilla física (solo vistas privadas). */
  verificacion?: Verificacion;
  /** True si el acta se reabrió alguna vez para corregirla (solo vistas privadas). */
  acta_reabierta?: boolean;
  arbitros: Arbitro[];
  created_at: string | null;
  updated_at: string | null;
}

export interface PlantelItem {
  id: number;
  nombre: string;
  numero_camiseta: number | null;
  foto_url?: string | null;
}

export interface EquipoDetalle {
  id: number | null;
  nombre: string;
  logo_url: string | null;
  color: string;
  plantel: PlantelItem[];
}

export interface FilaJugador {
  jugador_id: number;
  numero_camiseta: number | null;
  nombre: string;
  amonestaciones: number;
  exclusiones_2min: number;
  descalificaciones: number;
  goles: number;
  descalificado: boolean;
}

export interface TotalesEquipo {
  amonestaciones: number;
  exclusiones_2min: number;
  descalificaciones: number;
  goles: number;
}

export interface MarcadorLado {
  local: number;
  visitante: number;
}

export interface TimelineItem {
  id: number;
  minuto: number;
  tiempo: Tiempo | null;
  tipo: TipoEvento;
  equipo_id: number;
  equipo_lado: "local" | "visitante";
  jugador_id: number | null;
  jugador_nombre: string | null;
  color: string;
}

export type EstadoVerificacion = "PENDIENTE" | "VERIFICADA" | "CON_DIFERENCIAS";

export interface Verificacion {
  estado: EstadoVerificacion;
  /** Qué no coincide (solo CON_DIFERENCIAS). */
  nota: string | null;
  por: string | null;
  en: string | null;
}

export interface MvpPartido {
  jugador_id: number;
  nombre: string;
  numero_camiseta: number | null;
  foto_url: string | null;
  equipo_id: number;
  /** Solo en el detalle del partido. */
  equipo_lado?: "local" | "visitante";
  goles?: number;
}

export interface PartidoDetalle {
  disponible: boolean;
  estado: EstadoPartido;
  contexto: { categoria: Categoria; fase: string | null; estado: EstadoPartido };
  encabezado: {
    fecha: string | null;
    hora: string | null;
    cancha: string | null;
    arbitros: Arbitro[];
  };
  equipos: { local: EquipoDetalle; visitante: EquipoDetalle };
  marcador: {
    visible: boolean;
    final: MarcadorLado | null;
    primer_tiempo: MarcadorLado | null;
  };
  totales: { local: TotalesEquipo; visitante: TotalesEquipo } | null;
  score_por_tiempo: {
    primer_tiempo: MarcadorLado;
    segundo_tiempo: MarcadorLado;
  } | null;
  estadisticas_jugadores: {
    local: FilaJugador[] | PlantelItem[];
    visitante: FilaJugador[] | PlantelItem[];
  };
  timeline: TimelineItem[];
  metadata: { planillero_nombre: string | null; observaciones: string | null } | null;
  mvp?: MvpPartido | null;
  partido: Partido;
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
  /** Clave de idempotencia con la que lo envió la planilla (si la hubo). */
  client_event_id?: string | null;
  created_at: string | null;
  /** Rastro de auditoría: quién lo anotó (usuario y rol). */
  registrado_por?: string | null;
  registrado_por_rol?: string | null;
  /**
   * El evento fue eliminado del acta. El backend hace borrado lógico, así que
   * la fila sigue existiendo pero no cuenta para marcador ni estadísticas.
   * Las consultas normales ya no lo devuelven; llega marcado solo cuando se
   * reintenta un envío cuyo evento se borró mientras tanto.
   */
  eliminado?: boolean;
  eliminado_en?: string | null;
  eliminado_por?: string | null;
  eliminado_por_rol?: string | null;
}

export interface TiempoMuerto {
  id: number;
  partido_id: number;
  equipo_id: number;
  numero: number;
  minuto: number;
  client_event_id?: string | null;
  created_at: string | null;
}

/** Cifras agregadas del torneo (GET /estadisticas/resumen). */
export interface ResumenTorneo {
  equipos: number;
  jugadores: number;
  partidos_jugados: number;
  goles: number;
  categorias: Categoria[];
  fecha_inicio: string | null;
  fecha_fin: string | null;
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

export interface Transmision {
  id: number;
  titulo: string;
  youtube_id: string;
  url: string;
  en_vivo: boolean;
  created_at: string | null;
}

export interface Goleador {
  jugador_id: number;
  nombre_jugador: string;
  equipo_id: number;
  nombre_equipo: string;
  foto_url: string | null;
  categoria: Categoria;
  grupo: string;
  goles: number;
}

export type TipoActividad =
  | "CEREMONIA"
  | "REUNION_TECNICA"
  | "RECREATIVO"
  | "PREMIACION"
  | "OTRO";

export const TIPO_ACTIVIDAD_LABEL: Record<TipoActividad, string> = {
  CEREMONIA: "Ceremonia",
  REUNION_TECNICA: "Reunión técnica",
  RECREATIVO: "Recreativo",
  PREMIACION: "Premiación",
  OTRO: "Otro",
};

export const TIPOS_ACTIVIDAD: TipoActividad[] = [
  "CEREMONIA",
  "REUNION_TECNICA",
  "RECREATIVO",
  "PREMIACION",
  "OTRO",
];

export interface ActividadAgenda {
  id: number;
  titulo: string;
  descripcion: string | null;
  fecha: string;
  hora_inicio: string;
  hora_fin: string | null;
  tipo: TipoActividad;
  ubicacion: string | null;
  visible: boolean;
  created_at: string | null;
}

export interface PosicionFila {
  equipo_id: number;
  nombre_equipo: string;
  categoria: Categoria;
  grupo: string;
  pj: number;
  pg: number;
  pe: number;
  pp: number;
  gf: number;
  gc: number;
  dg: number;
  pts: number;
}
