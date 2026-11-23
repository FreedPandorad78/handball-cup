import { Link } from "react-router-dom";

/** Acceso a la guía del entrenador, visible donde se inscribe el equipo. */
export function EnlaceGuiaEntrenador({ texto = "¿Primera vez? Mira la guía paso a paso" }: { texto?: string }) {
  return (
    <Link
      to="/guia-entrenador"
      className="flex min-h-[48px] items-center justify-between gap-3 rounded-xl border border-gold/50 bg-gold/10 px-4 py-2 text-sm font-semibold text-navy transition-colors hover:bg-gold/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
    >
      <span>
        <span aria-hidden="true">📖 </span>
        {texto}
      </span>
      <span aria-hidden="true">→</span>
    </Link>
  );
}
