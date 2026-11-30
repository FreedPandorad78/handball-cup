import type {
  EstadoInscripcion,
  InscripcionResumen,
  Persona,
  TipoDocumento,
  TipoFoto,
  TipoPersona,
} from "../api/inscripcionesApi";
import { CONTACTO } from "./social";
import { reglasActuales } from "./reglas";

/**
 * Reglas y textos de la inscripción de equipos. Los textos los lee un
 * entrenador que quizá no es muy tecnológico: lenguaje simple y que digan qué
 * hacer. Los topes espejan `backend/app/utils/constants.py`.
 */

// Mínimo y máximo de jugadores y asistentes: ya no son fijos, se editan en el
// panel (Inscripciones). Ver lib/reglas y useSitio().reglas.
export const MAX_CAMISETA = 99;
/** Igual a VERSION_POLITICA_PRIVACIDAD del backend. */
export const VERSION_POLITICA = "2026-11";

export const ESTADO_INSCRIPCION: Record<
  EstadoInscripcion,
  { label: string; descripcion: string; clase: string }
> = {
  BORRADOR: {
    label: "Sin enviar",
    descripcion: "Todavía la estás llenando. Cuando esté completa, envíala.",
    clase: "bg-navy/10 text-navy",
  },
  ENVIADA: {
    label: "En revisión",
    descripcion: "La organización la está revisando. Te avisamos si hay que corregir algo.",
    clase: "bg-sky-100 text-sky-800",
  },
  OBSERVADA: {
    label: "Hay que corregir algo",
    descripcion: "La organización te pidió un cambio. Corrígelo y vuelve a enviarla.",
    clase: "bg-amber-100 text-amber-800",
  },
  APROBADA: {
    label: "Aprobada",
    descripcion: "¡Listo! Tu equipo ya está en el torneo.",
    clase: "bg-emerald-100 text-emerald-800",
  },
};

export const TIPO_DOCUMENTO_LABEL: Record<TipoDocumento, string> = {
  TI: "Tarjeta de identidad",
  CC: "Cédula de ciudadanía",
  RC: "Registro civil",
  CE: "Cédula de extranjería",
  PASAPORTE: "Pasaporte",
  OTRO: "Otro documento",
};

export const TIPOS_DOCUMENTO = Object.keys(TIPO_DOCUMENTO_LABEL) as TipoDocumento[];

// --- Nombres y documentos (mismas reglas que el backend) ----------------------

/** Documentos colombianos: solo números, con [mínimo, máximo] de cifras. */
const DOCUMENTO_NUMERICO: Partial<Record<TipoDocumento, [number, number]>> = {
  TI: [5, 11],
  CC: [5, 11],
  RC: [5, 11],
  CE: [4, 12],
};
const NOMBRE_DOCUMENTO: Partial<Record<TipoDocumento, string>> = {
  TI: "La tarjeta de identidad",
  CC: "La cédula",
  RC: "El registro civil",
  CE: "La cédula de extranjería",
};

export function documentoEsNumerico(tipo: TipoDocumento | ""): boolean {
  return tipo !== "" && tipo in DOCUMENTO_NUMERICO;
}

/** Mientras se escribe: a los documentos de solo números no les entran letras. */
export function limpiarDocumento(tipo: TipoDocumento | "", valor: string): string {
  return documentoEsNumerico(tipo) ? valor.replace(/[^\d.\s-]/g, "") : valor.replace(/[^A-Za-z\d.\s-]/g, "");
}

/** Mientras se escribe: al nombre no le entran números ni símbolos. */
export function limpiarNombre(valor: string): string {
  return valor.replace(/[^\p{L}\s'’-]/gu, "");
}

/** Mensaje si el número no sirve para ese tipo de documento; null si sirve. */
export function errorDocumento(tipo: TipoDocumento | "", valor: string): string | null {
  const numero = valor.replace(/[\s.-]/g, "").toUpperCase();
  if (!numero) return "Escribe el número del documento.";
  const rango = tipo ? DOCUMENTO_NUMERICO[tipo] : undefined;
  if (tipo && rango) {
    const [min, max] = rango;
    if (!/^\d+$/.test(numero)) return `${NOMBRE_DOCUMENTO[tipo]} lleva solo números, sin letras.`;
    if (numero.length < min || numero.length > max) {
      return `${NOMBRE_DOCUMENTO[tipo]} lleva de ${min} a ${max} números. Revísalo.`;
    }
    return null;
  }
  if (!/^(?=.*\d)[A-Z0-9]{4,20}$/.test(numero)) {
    return "Escribe el número del documento: de 4 a 20 letras y números, con al menos un número.";
  }
  return null;
}

/** Mensaje si el nombre de una persona no sirve; null si sirve. */
export function errorNombre(valor: string): string | null {
  const nombre = valor.trim().split(/\s+/).join(" ").replace(/’/g, "'");
  if (nombre.length < 3) return "Escribe el nombre completo.";
  if (/\d/.test(nombre)) return "El nombre no lleva números. Escribe solo letras.";
  if (!/^\p{L}+(?:[ '-]\p{L}+)*$/u.test(nombre)) return "Escribe solo letras, sin símbolos.";
  if (nombre.split(" ").length < 2) return "Escribe el nombre y el apellido.";
  if (nombre.length > 100) return "El nombre no puede pasar de 100 caracteres.";
  return null;
}

/**
 * Mensaje si el WhatsApp del entrenador no sirve; null si sirve. Igual que el
 * backend (validar_telefono): todos, también los colombianos, lo escriben con
 * + y el indicativo del país, porque desde el número solo no se sabe el país.
 */
export function errorTelefono(valor: string): string | null {
  let limpio = valor.trim().replace(/[^\d+]/g, "");
  if (limpio.startsWith("00")) limpio = `+${limpio.slice(2)}`;
  const general = "Escribe tu número de WhatsApp.";
  if (!limpio || limpio.slice(1).includes("+")) return general;
  if (!limpio.startsWith("+")) {
    return limpio.length >= 7
      ? "Escribe el número con + y el indicativo del país, por ejemplo +57 300 123 4567 si es de Colombia."
      : general;
  }
  const digitos = limpio.slice(1);
  if (digitos.length < 8 || digitos.length > 15) return general;
  if (digitos.startsWith("57") && digitos.length !== 12) return "Revisa el número: después del +57 van 10 cifras.";
  return null;
}

export const TIPO_PERSONA_LABEL: Record<TipoPersona, string> = {
  JUGADOR: "Jugador",
  ENTRENADOR: "Entrenador",
  ASISTENTE: "Asistente técnico",
};

export const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

// --- Fecha de nacimiento en tres listas (día, mes, año) ---------------------
// Un selector de calendario obliga a retroceder mes a mes 15 años en el
// celular; tres listas se llenan en segundos y no dependen del navegador.

export interface PartesFecha {
  dia: string;
  mes: string;
  anio: string;
}

export const FECHA_VACIA: PartesFecha = { dia: "", mes: "", anio: "" };

export function partesDeFecha(iso: string | null | undefined): PartesFecha {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  if (!m) return FECHA_VACIA;
  return { anio: m[1], mes: String(Number(m[2])), dia: String(Number(m[3])) };
}

/** «2011-05-20», o null si falta algo o la fecha no existe (31 de febrero). */
export function fechaDePartes({ dia, mes, anio }: PartesFecha): string | null {
  const d = Number(dia);
  const m = Number(mes);
  const a = Number(anio);
  if (!d || !m || !a) return null;
  const fecha = new Date(Date.UTC(a, m - 1, d));
  if (fecha.getUTCFullYear() !== a || fecha.getUTCMonth() !== m - 1 || fecha.getUTCDate() !== d) {
    return null;
  }
  return `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Años para la lista, del más reciente al más viejo. */
export function aniosDeNacimiento(hoy = new Date()): number[] {
  const actual = hoy.getFullYear();
  const anios: number[] = [];
  for (let a = actual - 3; a >= actual - 90; a--) anios.push(a);
  return anios;
}

export function formatoFecha(iso: string): string {
  const p = partesDeFecha(iso);
  if (!p.anio) return iso;
  return `${p.dia} de ${MESES[Number(p.mes) - 1].toLowerCase()} de ${p.anio}`;
}

// --- Progreso ------------------------------------------------------------------

export function personasDe(personas: Persona[], tipo: TipoPersona): Persona[] {
  return personas.filter((p) => p.tipo === tipo);
}

/** Las fotos que pide esta persona: cara, documento y, en TI/CC/CE, el reverso. */
export function fotosDe(p: Persona): TipoFoto[] {
  return p.pide_reverso ? ["cara", "documento", "reverso"] : ["cara", "documento"];
}

export function tieneFoto(p: Persona, tipo: TipoFoto): boolean {
  if (tipo === "cara") return p.tiene_foto_cara;
  if (tipo === "documento") return p.tiene_foto_documento;
  return Boolean(p.tiene_foto_reverso);
}

export function fotosFaltantes(p: Persona): number {
  return fotosDe(p).filter((t) => !tieneFoto(p, t)).length;
}

/** Resumen para «Mis equipos»: qué tan cerca está de poder enviarse. */
export function resumenProgreso(i: InscripcionResumen): {
  porcentaje: number;
  texto: string;
} {
  if (i.estado !== "BORRADOR" && i.estado !== "OBSERVADA") {
    return { porcentaje: 100, texto: `${i.total_jugadores} jugadores` };
  }
  if (i.faltantes.length === 0) {
    return { porcentaje: 100, texto: "Completa: ya la puedes enviar" };
  }
  // Pesa sobre todo llegar al mínimo de jugadores; las fotos el resto. Las
  // fotos se miden contra las que hacen falta como mínimo (7 jugadores + el
  // entrenador, ~3 cada uno: cara, frente y reverso), no contra las cargadas: si no, una inscripción
  // vacía —sin fotos pendientes porque no hay nadie— salía casi a la mitad.
  const { min_jugadores: MIN_JUGADORES, max_jugadores: MAX_JUGADORES } = reglasActuales();
  const jugadores = Math.min(i.total_jugadores, MIN_JUGADORES) / MIN_JUGADORES;
  const personas = i.total_jugadores + i.total_asistentes;
  const fotosHechas = Math.max(personas * 3 - i.fotos_pendientes, 0);
  const fotosEsperadas = Math.max(personas, MIN_JUGADORES + 1) * 3;
  const fotos = Math.min(fotosHechas / fotosEsperadas, 1);
  const porcentaje = Math.min(95, Math.round((jugadores * 0.6 + fotos * 0.4) * 100));
  const partes = [`${i.total_jugadores} de ${MAX_JUGADORES} jugadores`];
  if (i.fotos_pendientes > 0) {
    partes.push(`${i.fotos_pendientes} foto${i.fotos_pendientes === 1 ? "" : "s"} pendiente${i.fotos_pendientes === 1 ? "" : "s"}`);
  }
  return { porcentaje, texto: partes.join(" · ") };
}

/** Camisetas usadas por OTROS jugadores (para avisar antes de guardar). */
export function camisetasOcupadas(personas: Persona[], excluirId?: number): Set<number> {
  return new Set(
    personas
      .filter((p) => p.id !== excluirId && p.numero_camiseta != null)
      .map((p) => p.numero_camiseta as number),
  );
}

// --- Ayuda por WhatsApp ------------------------------------------------------

/** Enlace de WhatsApp a la organización, o null si no hay número configurado. */
/**
 * Número para wa.me a partir del WhatsApp que escribió el entrenador. Los
 * celulares colombianos (10 cifras que empiezan por 3) se escriben sin
 * indicativo: se les agrega el 57. Los que traen «+» se dejan como vienen.
 */
export function numeroWhatsApp(telefono: string | null | undefined): string {
  const limpio = (telefono ?? "").trim();
  const digitos = limpio.replace(/\D/g, "");
  if (!limpio.startsWith("+") && digitos.length === 10 && digitos.startsWith("3")) return `57${digitos}`;
  return digitos;
}

export function enlaceWhatsApp(
  mensaje: string,
  numero: string = CONTACTO.whatsapp,
): string | null {
  const digitos = (numero ?? "").replace(/\D/g, "");
  if (digitos.length < 7) return null;
  return `https://wa.me/${digitos}?text=${encodeURIComponent(mensaje)}`;
}
