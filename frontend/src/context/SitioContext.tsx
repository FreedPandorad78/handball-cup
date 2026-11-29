import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { inscripcionesApi, type ReglasInscripcion } from "../api/inscripcionesApi";
import { sitioApi, type DatosSitio } from "../api/sitioApi";
import { REGLAS_POR_DEFECTO, fijarReglas } from "../lib/reglas";
import { CONTACTO, SOCIALS, armarRedes, type Social } from "../lib/social";

/**
 * Datos del torneo que se editan desde el panel (contacto, redes, responsable
 * de los datos, reglas de la inscripción). Se cargan una vez al abrir la app.
 * Lo que no esté configurado —o si el servidor no responde— usa los valores de
 * siempre, así que nada se rompe.
 */
export interface Sitio {
  contacto: { email: string; whatsapp: string; ubicacion: string };
  redes: Social[];
  responsable: { nombre: string; nit: string; domicilio: string; plazoBorrado: string };
  reglas: ReglasInscripcion;
  /** Vuelve a leer todo (después de guardar en el panel). */
  recargar: () => Promise<void>;
}

const POR_DEFECTO: Sitio = {
  contacto: { ...CONTACTO },
  redes: SOCIALS,
  responsable: { nombre: "", nit: "", domicilio: "", plazoBorrado: "" },
  reglas: REGLAS_POR_DEFECTO,
  recargar: async () => {},
};

const SitioContext = createContext<Sitio>(POR_DEFECTO);

export function armarSitio(datos: DatosSitio | null, reglas: Partial<ReglasInscripcion> | null): Omit<Sitio, "recargar"> {
  const d = datos;
  return {
    contacto: {
      email: d?.email || CONTACTO.email,
      whatsapp: d?.whatsapp || CONTACTO.whatsapp,
      ubicacion: d?.ubicacion || CONTACTO.ubicacion,
    },
    redes: d ? armarRedes(d) : SOCIALS,
    responsable: {
      nombre: d?.responsable_nombre || "",
      nit: d?.responsable_nit || "",
      domicilio: d?.responsable_domicilio || "",
      plazoBorrado: d?.plazo_borrado || "",
    },
    reglas: fijarReglas(reglas ?? {}),
  };
}

export function SitioProvider({ children }: { children: ReactNode }) {
  const [sitio, setSitio] = useState<Omit<Sitio, "recargar">>(POR_DEFECTO);

  const recargar = useCallback(async () => {
    const [datos, estado] = await Promise.allSettled([sitioApi.get(), inscripcionesApi.estado()]);
    setSitio(
      armarSitio(
        datos.status === "fulfilled" ? datos.value : null,
        estado.status === "fulfilled" ? estado.value : null,
      ),
    );
  }, []);

  useEffect(() => {
    void recargar();
  }, [recargar]);

  const valor = useMemo(() => ({ ...sitio, recargar }), [sitio, recargar]);
  return <SitioContext.Provider value={valor}>{children}</SitioContext.Provider>;
}

export function useSitio(): Sitio {
  return useContext(SitioContext);
}
