import { useCallback, useEffect, useRef, useState } from "react";
import { getErrorMessage } from "../api/client";

interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  /** Vuelve a cargar mostrando el estado de carga. Para reintentar tras un error. */
  reload: () => void;
  /**
   * Vuelve a pedir los datos SIN tocar `loading` ni `error`. Para refrescos en
   * segundo plano: con `reload` la página entera parpadearía al spinner en cada
   * refresco, y un fallo de red dejaría al usuario mirando una pantalla de
   * error en vez de los datos que ya tenía.
   */
  refrescar: () => Promise<void>;
}

/**
 * Ejecuta una función async y expone estados de loading/error/data.
 * `deps` controla cuándo volver a ejecutar (igual que useEffect).
 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  // `fn` es casi siempre una arrow function nueva en cada render; el ref deja
  // que `refrescar` use la última sin cambiar de identidad en cada render.
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const montado = useRef(true);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  const refrescar = useCallback(async () => {
    try {
      const resultado = await fnRef.current();
      if (montado.current) {
        setData(resultado);
        setError(null);
      }
    } catch {
      // Silencio a propósito: un refresco que falla conserva lo último bueno.
      // Mejor un marcador de hace 30 segundos que una pantalla de error.
    }
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fn()
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  return { data, loading, error, reload, refrescar };
}
