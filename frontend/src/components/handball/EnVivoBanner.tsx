import { Link, useLocation } from "react-router-dom";
import { transmisionesApi } from "../../api/transmisionesApi";
import { useAsync } from "../../hooks/useAsync";
import { useAutoRefresco } from "../../hooks/useAutoRefresco";

/**
 * Franja roja bajo el encabezado mientras el admin tenga una transmisión
 * marcada «en vivo». Va en todas las páginas públicas menos en Transmisiones,
 * que ya la muestra arriba. Si la consulta falla no muestra nada: es un aviso,
 * no puede romper la página.
 */
export function EnVivoBanner() {
  const { pathname } = useLocation();
  const { data, refrescar } = useAsync(() => transmisionesApi.list(), []);
  useAutoRefresco(refrescar, { intervalo: 60_000 });

  const enVivo = data?.filter((t) => t.en_vivo) ?? [];
  if (enVivo.length === 0 || pathname.startsWith("/transmisiones")) return null;

  const titulo =
    enVivo.length === 1 ? enVivo[0].titulo : `${enVivo.length} partidos transmitiéndose`;

  return (
    <Link
      to="/transmisiones"
      className="block bg-red-600 text-white transition-colors hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
    >
      <span className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2.5 text-sm">
        <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75 motion-reduce:hidden" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-white" />
        </span>
        <span className="shrink-0 font-bold uppercase tracking-wide">En vivo</span>
        <span className="min-w-0 flex-1 truncate">{titulo}</span>
        <span className="shrink-0 font-semibold underline-offset-2">Ver →</span>
      </span>
    </Link>
  );
}
