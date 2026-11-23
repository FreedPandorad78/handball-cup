import { client } from "./client";
import type { Categoria } from "../lib/categories";

// Armar el Excel de todo el torneo puede tardar más que los 15 s del cliente.
const TIMEOUT_MS = 60_000;

/** Nombre del archivo que manda el servidor (o uno razonable si no viene). */
function nombreArchivo(disposicion: string | undefined, porDefecto: string): string {
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposicion ?? "");
  return m ? decodeURIComponent(m[1]) : porDefecto;
}

export const reportesApi = {
  /** Descarga el Excel del torneo (todo, o una sola categoría) y lo guarda. */
  async descargarTorneo(categoria?: Categoria | ""): Promise<void> {
    const res = await client.get<Blob>("/reportes/torneo.xlsx", {
      params: categoria ? { categoria } : undefined,
      responseType: "blob",
      timeout: TIMEOUT_MS,
    });
    const url = URL.createObjectURL(res.data);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = nombreArchivo(res.headers["content-disposition"], "medellin-handball-cup.xlsx");
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    URL.revokeObjectURL(url);
  },
};
