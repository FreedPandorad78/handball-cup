import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/**
 * Al pasar a otra página, se empieza desde arriba.
 *
 * Es una SPA: el navegador no recarga al cambiar de apartado y dejaba el
 * scroll donde estaba. En el celular, quien bajaba hasta el pie de una página
 * y tocaba otro apartado lo veía empezar desde abajo.
 *
 * Solo al ir a una página nueva (PUSH/REPLACE). Con «atrás» (POP) no se toca:
 * ahí lo esperado es volver a donde se estaba. Tampoco con un #ancla, que
 * apunta a una parte concreta, ni cuando solo cambia la ?consulta (filtros,
 * el partido abierto en la planilla).
 */
export function ScrollArriba() {
  const { pathname, hash } = useLocation();
  const tipo = useNavigationType();
  const anterior = useRef(pathname);

  useEffect(() => {
    if (anterior.current === pathname) return;
    anterior.current = pathname;
    if (tipo === "POP" || hash) return;
    // Sin animación: la hoja de estilos pide scroll suave y se veía la página
    // nueva subir desde abajo.
    window.scrollTo?.({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, hash, tipo]);

  return null;
}
