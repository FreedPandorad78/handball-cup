import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "./Button";

/**
 * Estado de error de una vista.
 *
 * `onRetry` es para fallos que pueden resolverse solos (red caída, servidor
 * dormido). Para un recurso que no existe NO tiene sentido: reintentar un 404
 * falla siempre. En ese caso se pasa `volverA`, para que la página no sea un
 * callejón sin salida — en móvil no hay barra superior y el usuario quedaba
 * atrapado sin ningún enlace al sitio.
 */
export function ErrorState({
  message = "No se pudieron cargar los datos.",
  onRetry,
  volverA,
  volverLabel = "Volver al inicio",
  children,
}: {
  message?: string;
  onRetry?: () => void;
  /** Ruta de escape. Si se pasa, se muestra siempre. */
  volverA?: string;
  volverLabel?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-3 rounded-xl border border-red-200 bg-red-50 px-6 py-10 text-center"
      role="alert"
    >
      <p className="text-sm font-medium text-red-700">{message}</p>
      {children}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {onRetry && (
          <Button variant="ghost" size="sm" onClick={onRetry}>
            Reintentar
          </Button>
        )}
        {volverA && (
          <Link
            to={volverA}
            className="inline-flex min-h-[36px] items-center rounded-lg px-3 text-sm font-semibold text-red-800 underline hover:bg-red-100"
          >
            {volverLabel}
          </Link>
        )}
      </div>
    </div>
  );
}
