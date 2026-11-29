import { client, unwrap } from "./client";
import type { ConfigFixture } from "./fixtureApi";

/** Datos del torneo editables desde el panel. null = usar el valor de siempre. */
export interface DatosSitio {
  whatsapp: string | null;
  email: string | null;
  ubicacion: string | null;
  youtube: string | null;
  instagram: string | null;
  facebook: string | null;
  tiktok: string | null;
  twitter: string | null;
  responsable_nombre: string | null;
  responsable_nit: string | null;
  responsable_domicilio: string | null;
  plazo_borrado: string | null;
}

export type AjustesFixture = Omit<ConfigFixture, "categorias">;

export const sitioApi = {
  async get(): Promise<DatosSitio> {
    const res = await client.get<{ data: DatosSitio }>("/sitio");
    return unwrap(res.data);
  },
  async guardar(input: Partial<DatosSitio>): Promise<DatosSitio> {
    const res = await client.put<{ data: DatosSitio }>("/sitio", input);
    return unwrap(res.data);
  },
  async ajustesFixture(): Promise<AjustesFixture | null> {
    const res = await client.get<{ data: { ajustes: AjustesFixture | null } }>("/fixture/ajustes");
    return unwrap(res.data).ajustes;
  },
  async guardarAjustesFixture(ajustes: AjustesFixture): Promise<void> {
    await client.put("/fixture/ajustes", ajustes);
  },
};
