import type { Evento } from "../../api/types";

/**
 * Marca visual de cada evento del partido, dibujada (no emoji): las tarjetas
 * son rectángulos de su color, la exclusión «2'» y el gol «G», como se anota en
 * balonmano. Se ve igual en todos los celulares. Es decorativa: el nombre del
 * evento siempre está escrito al lado o en el `title`.
 */
export function MarcaEvento({ tipo, className = "" }: { tipo: Evento["tipo"]; className?: string }) {
  if (tipo === "TARJETA_AMARILLA" || tipo === "TARJETA_ROJA") {
    return (
      <span
        aria-hidden="true"
        className={`inline-block h-4 w-3 shrink-0 rounded-[2px] ring-1 ring-black/10 ${
          tipo === "TARJETA_AMARILLA" ? "bg-yellow-400" : "bg-red-600"
        } ${className}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      translate="no"
      className={`inline-flex h-5 min-w-[1.25rem] shrink-0 items-center justify-center rounded px-1 text-[11px] font-bold leading-none ${
        tipo === "GOL" ? "bg-gold/25 text-gold-dark" : "bg-navy/10 text-navy"
      } ${className}`}
    >
      {tipo === "GOL" ? "G" : "2'"}
    </span>
  );
}
