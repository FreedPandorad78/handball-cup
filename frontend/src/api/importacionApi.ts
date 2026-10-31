import { client, unwrap } from "./client";
import type { Categoria } from "./types";

export interface ErrorImportacion {
  hoja: string;
  fila: number | null;
  mensaje: string;
}

export interface ResultadoImportacion {
  valido: boolean;
  importado: boolean;
  resumen: {
    equipos_nuevos: number;
    equipos_existentes: number;
    jugadores_nuevos: number;
    jugadores_ya_cargados: number;
  };
  equipos: {
    nombre: string;
    categoria: Categoria;
    grupo: string;
    nuevo: boolean;
    jugadores_nuevos: number;
  }[];
  errores: ErrorImportacion[];
  total_errores: number;
  advertencias: string[];
}

// Un Excel de nóminas tarda más que una petición normal, y si el servidor
// estaba dormido (plan gratis de Render) tarda casi un minuto en responder.
const TIMEOUT = 90_000;

function formulario(archivo: File) {
  const datos = new FormData();
  datos.append("archivo", archivo);
  return datos;
}

export const importacionApi = {
  /** Descarga la plantilla .xlsx y la guarda en el equipo. */
  async descargarPlantilla(): Promise<void> {
    const res = await client.get<Blob>("/importar/plantilla", {
      responseType: "blob",
      timeout: TIMEOUT,
    });
    const url = URL.createObjectURL(res.data);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = "plantilla-equipos-jugadores.xlsx";
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    URL.revokeObjectURL(url);
  },

  /** Revisa el archivo sin guardar nada. */
  async revisar(archivo: File): Promise<ResultadoImportacion> {
    // El cliente manda JSON por defecto, y con ese Content-Type axios
    // convierte el FormData a JSON y el archivo se pierde.
    const res = await client.post<{ data: ResultadoImportacion }>(
      "/importar",
      formulario(archivo),
      { headers: { "Content-Type": "multipart/form-data" }, timeout: TIMEOUT },
    );
    return unwrap(res.data);
  },

  /** Guarda todo (o nada, si el archivo tiene errores). */
  async confirmar(archivo: File): Promise<ResultadoImportacion> {
    const res = await client.post<{ data: ResultadoImportacion }>(
      "/importar?confirmar=1",
      formulario(archivo),
      { headers: { "Content-Type": "multipart/form-data" }, timeout: TIMEOUT },
    );
    return unwrap(res.data);
  },
};
