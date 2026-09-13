import type { PosicionFila } from "../../api/types";
import { EmptyState } from "../ui/EmptyState";

// Orden convencional de una tabla de posiciones: jugados, ganados, empatados,
// perdidos. Estaba PG-PP-PE, con los empates al final.
const COLS = [
  { key: "pj", label: "PJ", titulo: "Partidos jugados" },
  { key: "pg", label: "PG", titulo: "Partidos ganados" },
  { key: "pe", label: "PE", titulo: "Partidos empatados" },
  { key: "pp", label: "PP", titulo: "Partidos perdidos" },
  { key: "gf", label: "GF", titulo: "Goles a favor" },
  { key: "gc", label: "GC", titulo: "Goles en contra" },
  { key: "dg", label: "DG", titulo: "Diferencia de goles" },
  { key: "pts", label: "PTS", titulo: "Puntos" },
] as const;

export function StandingsTable({ filas }: { filas: PosicionFila[] }) {
  if (filas.length === 0) {
    return (
      <EmptyState
        title="Sin partidos finalizados"
        message="La tabla se calcula con los partidos finalizados."
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-navy/10 text-xs uppercase text-navy/60">
            <th className="w-8 py-2 pl-2 text-left font-semibold">#</th>
            <th className="py-2 text-left font-semibold">Equipo</th>
            {COLS.map((c) => (
              <th
                key={c.key}
                className="w-9 px-1 py-2 text-center font-semibold"
                // Las siglas no se entienden solas; `abbr` las expone al lector
                // de pantalla y `title` al pasar el cursor.
                abbr={c.titulo}
                title={c.titulo}
                scope="col"
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila, i) => (
            <tr
              key={fila.equipo_id}
              className="border-b border-navy/5 last:border-0"
            >
              <td className="py-2 pl-2 font-display text-navy/40">{i + 1}</td>
              <td className="max-w-[9rem] truncate py-2 pr-2 font-semibold text-navy">
                {fila.nombre_equipo}
              </td>
              {COLS.map((c) => (
                <td
                  key={c.key}
                  className={`px-1 py-2 text-center ${
                    c.key === "pts"
                      ? "font-display text-lg text-gold-dark"
                      : c.key === "dg"
                        ? "font-semibold text-navy"
                        : "text-navy/70"
                  }`}
                >
                  {c.key === "dg" && fila.dg > 0 ? `+${fila.dg}` : fila[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
