import type { PosicionFila } from "../../api/types";
import { EmptyState } from "../ui/EmptyState";

const COLS = [
  { key: "PJ", label: "PJ" },
  { key: "PG", label: "PG" },
  { key: "PE", label: "PE" },
  { key: "PP", label: "PP" },
  { key: "DG", label: "DG" },
  { key: "PTS", label: "PTS" },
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
      <table className="w-full min-w-[420px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-navy/10 text-xs uppercase text-navy/60">
            <th className="py-2 pl-2 text-left font-semibold">#</th>
            <th className="py-2 text-left font-semibold">Equipo</th>
            {COLS.map((c) => (
              <th key={c.key} className="px-2 py-2 text-center font-semibold">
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
              <td className="py-2 pr-2 font-semibold text-navy">
                {fila.nombre_equipo}
              </td>
              {COLS.map((c) => (
                <td
                  key={c.key}
                  className={`px-2 py-2 text-center ${
                    c.key === "PTS"
                      ? "font-display text-lg text-gold-dark"
                      : "text-navy/70"
                  }`}
                >
                  {fila[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
