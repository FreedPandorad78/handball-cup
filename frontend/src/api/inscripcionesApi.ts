import { client, unwrap } from "./client";
import type { LoginResponse } from "./authApi";
import type { Categoria } from "../lib/categories";

/**
 * Inscripción de equipos (ver backend/README «Inscripción de equipos»).
 *
 * Todo lo de acá son datos PRIVADOS (documentos y fotos de menores): solo los
 * ve el entrenador dueño de la inscripción y la organización.
 */

export type EstadoInscripcion = "BORRADOR" | "ENVIADA" | "OBSERVADA" | "APROBADA";
export type TipoPersona = "JUGADOR" | "ENTRENADOR" | "ASISTENTE";
export type TipoDocumento = "TI" | "CC" | "RC" | "CE" | "PASAPORTE" | "OTRO";
export type TipoFoto = "cara" | "documento" | "reverso";

/** Reglas de la inscripción, editables desde el panel. */
export interface ReglasInscripcion {
  min_jugadores: number;
  max_jugadores: number;
  max_asistentes: number;
  max_inscripciones: number;
}

export interface EstadoPublico extends Partial<ReglasInscripcion> {
  abiertas: boolean;
  anio_edicion: number | null;
}

export interface ConfigInscripcion extends EstadoPublico {
  codigo: string | null;
  updated_at: string | null;
}

export interface RegistroInput {
  nombre: string;
  telefono: string;
  correo: string;
  password: string;
  codigo: string;
  acepta_politica: boolean;
}

export interface Persona {
  id: number;
  inscripcion_id: number;
  tipo: TipoPersona;
  nombre: string;
  numero_camiseta: number | null;
  tipo_documento: TipoDocumento;
  numero_documento: string;
  fecha_nacimiento: string;
  edad: number;
  tiene_foto_cara: boolean;
  tiene_foto_documento: boolean;
  /** Foto de atrás del documento (TI, CC y CE la piden: la fecha de nacimiento de la TI está atrás). */
  tiene_foto_reverso?: boolean;
  pide_reverso?: boolean;
  observacion: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface PersonaInput {
  tipo?: TipoPersona;
  nombre: string;
  numero_camiseta?: number | null;
  tipo_documento: TipoDocumento;
  numero_documento: string;
  fecha_nacimiento: string;
}

/** Fila del listado (sin personas). */
export interface InscripcionResumen {
  id: number;
  delegado_id: number;
  delegado_nombre: string | null;
  delegado_correo: string | null;
  delegado_telefono: string | null;
  nombre_equipo: string;
  categoria: Categoria;
  estado: EstadoInscripcion;
  editable: boolean;
  observacion: string | null;
  equipo_id: number | null;
  total_jugadores: number;
  total_asistentes: number;
  fotos_pendientes: number;
  faltantes: string[];
  politica_version: string | null;
  politica_aceptada_at: string | null;
  enviada_at: string | null;
  revisada_at: string | null;
  revisada_por?: string | null;
  created_at: string | null;
  updated_at: string | null;
  /** Solo para la gestión: cuántas personas tienen el documento en otro equipo. */
  alertas?: number;
}

/** Algo que el organizador debería mirar dos veces antes de aprobar. */
export interface AlertaInscripcion {
  persona_id: number;
  tipo: "DOCUMENTO_REPETIDO";
  otra_inscripcion_id: number;
  mensaje: string;
}

export interface Inscripcion extends Omit<InscripcionResumen, "alertas"> {
  personas: Persona[];
  /** Solo para la gestión. */
  alertas?: AlertaInscripcion[];
}

export interface InscripcionInput {
  nombre_equipo: string;
  categoria: Categoria;
  /** Solo la gestión: a nombre de qué entrenador. */
  delegado_id?: number;
}

export interface CuentaEntrenador {
  id: number;
  nombre: string;
  correo: string;
  telefono: string | null;
  activo: boolean;
  total_inscripciones: number;
}

export interface ObservacionInput {
  observacion: string | null;
  personas: { id: number; observacion: string }[];
}

/** Números de camiseta del equipo ya aprobado (los jugadores reales del torneo). */
export interface CamisetasEquipo {
  equipo_id: number;
  /** Con un partido en curso no se cambian números. */
  jugando_ahora: boolean;
  jugadores: { id: number; nombre: string; numero_camiseta: number | null }[];
}

const base = (id: number) => `/inscripciones/${id}`;
const rutaFoto = (id: number, personaId: number, tipo: TipoFoto) =>
  `${base(id)}/personas/${personaId}/fotos/${tipo}`;

// Subir una foto con mala señal tarda más que los 15 s del cliente general.
const TIMEOUT_FOTO_MS = 90_000;

export const inscripcionesApi = {
  async estado(): Promise<EstadoPublico> {
    const res = await client.get<{ data: EstadoPublico }>("/inscripcion/estado");
    return unwrap(res.data);
  },

  /** Crea la cuenta del entrenador. Devuelve el token: entra directo. */
  async registro(input: RegistroInput): Promise<LoginResponse> {
    const res = await client.post<{ data: LoginResponse }>("/inscripcion/registro", input);
    return unwrap(res.data);
  },

  async config(): Promise<ConfigInscripcion> {
    const res = await client.get<{ data: ConfigInscripcion }>("/inscripcion/config");
    return unwrap(res.data);
  },

  async guardarConfig(
    input: Partial<Pick<ConfigInscripcion, "abiertas" | "codigo"> & ReglasInscripcion>,
  ): Promise<ConfigInscripcion> {
    const res = await client.put<{ data: ConfigInscripcion }>("/inscripcion/config", input);
    return unwrap(res.data);
  },

  async list(): Promise<InscripcionResumen[]> {
    const res = await client.get<{ data: InscripcionResumen[] }>("/inscripciones");
    return unwrap(res.data);
  },

  async get(id: number): Promise<Inscripcion> {
    const res = await client.get<{ data: Inscripcion }>(base(id));
    return unwrap(res.data);
  },

  async entrenadores(): Promise<CuentaEntrenador[]> {
    const res = await client.get<{ data: CuentaEntrenador[] }>("/inscripcion/entrenadores");
    return unwrap(res.data);
  },

  /** El entrenador olvidó su clave: la gestión le pone una nueva (solo entrenadores). */
  async claveEntrenador(id: number, password: string): Promise<CuentaEntrenador> {
    const res = await client.put<{ data: CuentaEntrenador }>(`/inscripcion/entrenadores/${id}/clave`, { password });
    return unwrap(res.data);
  },

  /** Plan B: la gestión crea la cuenta de un entrenador (solo de entrenador). */
  async crearEntrenador(input: Omit<RegistroInput, "codigo" | "acepta_politica">): Promise<CuentaEntrenador> {
    const res = await client.post<{ data: CuentaEntrenador }>("/inscripcion/entrenadores", input);
    return unwrap(res.data);
  },

  async observar(id: number, input: ObservacionInput): Promise<Inscripcion> {
    const res = await client.post<{ data: Inscripcion }>(`${base(id)}/observar`, input);
    return unwrap(res.data);
  },

  async camisetas(id: number): Promise<CamisetasEquipo> {
    const res = await client.get<{ data: CamisetasEquipo }>(`${base(id)}/camisetas`);
    return unwrap(res.data);
  },

  async guardarCamisetas(
    id: number,
    jugadores: { id: number; numero_camiseta: number | null }[],
  ): Promise<CamisetasEquipo> {
    const res = await client.put<{ data: CamisetasEquipo }>(`${base(id)}/camisetas`, { jugadores });
    return unwrap(res.data);
  },

  async aprobar(id: number, grupo = "A"): Promise<Inscripcion> {
    const res = await client.post<{ data: Inscripcion }>(`${base(id)}/aprobar`, { grupo });
    return unwrap(res.data);
  },

  async create(input: InscripcionInput): Promise<Inscripcion> {
    const res = await client.post<{ data: Inscripcion }>("/inscripciones", input);
    return unwrap(res.data);
  },

  async update(id: number, input: Partial<InscripcionInput>): Promise<Inscripcion> {
    const res = await client.put<{ data: Inscripcion }>(base(id), input);
    return unwrap(res.data);
  },

  async remove(id: number): Promise<void> {
    await client.delete(base(id));
  },

  async enviar(id: number, aceptaPolitica: boolean): Promise<Inscripcion> {
    const res = await client.post<{ data: Inscripcion }>(`${base(id)}/enviar`, {
      acepta_politica: aceptaPolitica,
    });
    return unwrap(res.data);
  },

  async agregarPersona(id: number, input: PersonaInput): Promise<Persona> {
    const res = await client.post<{ data: Persona }>(`${base(id)}/personas`, input);
    return unwrap(res.data);
  },

  async actualizarPersona(
    id: number,
    personaId: number,
    input: Partial<PersonaInput>,
  ): Promise<Persona> {
    const res = await client.put<{ data: Persona }>(`${base(id)}/personas/${personaId}`, input);
    return unwrap(res.data);
  },

  async eliminarPersona(id: number, personaId: number): Promise<void> {
    await client.delete(`${base(id)}/personas/${personaId}`);
  },

  async subirFoto(
    id: number,
    personaId: number,
    tipo: TipoFoto,
    foto: Blob,
  ): Promise<Persona> {
    const form = new FormData();
    form.append("foto", foto, `${tipo}.jpg`);
    const res = await client.put<{ data: Persona }>(rutaFoto(id, personaId, tipo), form, {
      // Igual que en importacionApi: con el Content-Type JSON por defecto,
      // axios convertiría el FormData a JSON y la foto se perdería.
      headers: { "Content-Type": "multipart/form-data" },
      timeout: TIMEOUT_FOTO_MS,
    });
    return unwrap(res.data);
  },

  /**
   * La foto como Blob. No hay URL pública: el backend exige el token, así que
   * no sirve un <img src> directo; se baja con el cliente y se muestra con
   * URL.createObjectURL.
   */
  async verFoto(id: number, personaId: number, tipo: TipoFoto): Promise<Blob> {
    const res = await client.get<Blob>(rutaFoto(id, personaId, tipo), {
      responseType: "blob",
      timeout: TIMEOUT_FOTO_MS,
    });
    return res.data;
  },
};
