import { useAuth } from "./useAuth";

/**
 * Rutas del panel en el que está el usuario según su rol.
 *
 * Las mismas pantallas (planilla y guía) viven bajo `/admin` y bajo `/staff`.
 * Enlazarlas a dedo hacía que el organizador saliera de su panel al tocar
 * «Guía»: perdía la barra de navegación del admin y el encabezado lo saludaba
 * como planillero. Con esto cada rol se queda en su propio panel.
 */
export function usePanelRutas() {
  const { puedeGestionar, role } = useAuth();
  // Estadísticas corrige actas desde su propio panel (/reportes).
  const base = puedeGestionar ? "/admin" : role === "ESTADISTICAS" ? "/reportes" : "/staff";
  return {
    base,
    planilla: `${base}/planilla`,
    guia: `${base}/guia-planillero`,
  };
}
