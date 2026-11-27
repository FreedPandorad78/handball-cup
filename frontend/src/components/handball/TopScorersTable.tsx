import type { Goleador } from "../../api/types";
import { iniciales } from "../../lib/format";
import { puestosConEmpate } from "../../lib/ranking";
import { EmptyState } from "../ui/EmptyState";

// Oro, plata y bronce para el podio. El resto queda en gris: antes los diez
// primeros se veían exactamente igual y había que leer los números para saber
// quién iba ganando.
const PODIO = [
  "bg-gold text-navy",
  "bg-navy/25 text-navy",
  "bg-[#b5651d]/25 text-[#7a410f]",
];

export function TopScorersTable({ goleadores }: { goleadores: Goleador[] }) {
  if (goleadores.length === 0) {
    return <EmptyState title="Sin goles registrados" />;
  }

  // Empatados comparten puesto y color de podio.
  const puestos = puestosConEmpate(goleadores, (g) => g.goles);

  return (
    <ol className="divide-y divide-navy/5">
      {goleadores.map((g, i) => (
        <li
          key={`${g.jugador_id}-${g.equipo_id}`}
          className="flex items-center gap-3 py-2.5"
        >
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-center font-display text-sm ${
              PODIO[puestos[i] - 1] ?? "text-navy/40"
            }`}
            aria-label={`Puesto ${puestos[i]}`}
          >
            {puestos[i]}
          </span>
          {g.foto_url ? (
            <img
              src={g.foto_url}
              alt={g.nombre_jugador}
              className="h-9 w-9 rounded-full border border-navy/10 object-cover"
            />
          ) : (
            <span translate="no" className="flex h-9 w-9 items-center justify-center rounded-full bg-navy/10 text-xs font-semibold text-navy">
              {iniciales(g.nombre_jugador)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p translate="no" className="truncate text-sm font-semibold text-navy">
              {g.nombre_jugador}
            </p>
            <p translate="no" className="truncate text-xs text-navy/60">{g.nombre_equipo}</p>
          </div>
          <span className="heading text-xl text-gold-dark">{g.goles}</span>
        </li>
      ))}
    </ol>
  );
}
