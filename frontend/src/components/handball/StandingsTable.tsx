import { useState } from "react";
import type { PosicionFila } from "../../api/types";
import { EmptyState } from "../ui/EmptyState";

// Orden convencional de una tabla de posiciones: jugados, ganados, empatados,
// perdidos. `esencial` marca lo que se ve siempre en el celular: antes la
// tabla medía 520 px fijos y en un teléfono los PUNTOS quedaban escondidos a
// la derecha, justo lo que más mira el público.
const COLS = [
  { key: "pj", label: "PJ", titulo: "Partidos jugados", esencial: true },
  { key: "pg", label: "PG", titulo: "Partidos ganados", esencial: false },
  { key: "pe", label: "PE", titulo: "Partidos empatados", esencial: false },
  { key: "pp", label: "PP", titulo: "Partidos perdidos", esencial: false },
  { key: "gf", label: "GF", titulo: "Goles a favor", esencial: false },
  { key: "gc", label: "GC", titulo: "Goles en contra", esencial: false },
  { key: "dg", label: "DG", titulo: "Diferencia de goles", esencial: true },
  { key: "pts", label: "PTS", titulo: "Puntos", esencial: true },
] as const;

export function StandingsTable({ filas }: { filas: PosicionFila[] }) {
  // Solo aplica en pantallas chicas; desde `sm` la tabla siempre va completa.
  const [completa, setCompleta] = useState(false);

  if (filas.length === 0) {
    return (
      <EmptyState
        title="La tabla todavía no arrancó"
        message="Se calcula con los partidos ya finalizados."
      />
    );
  }

  const visible = (esencial: boolean) =>
    esencial || completa ? "" : "hidden sm:table-cell";
  // En la vista completa del celular, posición y equipo quedan fijos al
  // deslizar: si no, al ver los goles se pierde de qué equipo son.
  const fijo = completa ? "sticky z-10 bg-white sm:static" : "";

  return (
    <div>
      <div className="overflow-x-auto">
        <table
          className={`w-full border-collapse text-sm ${
            completa ? "min-w-[520px]" : "sm:min-w-[520px]"
          }`}
        >
          <thead>
            <tr className="border-b border-navy/10 text-xs uppercase text-navy/60">
              <th className={`${fijo} left-0 w-8 py-2 pl-2 text-left font-semibold`}>#</th>
              <th className={`${fijo} left-8 py-2 text-left font-semibold`}>Equipo</th>
              {COLS.map((c) => (
                <th
                  key={c.key}
                  className={`${visible(c.esencial)} px-1 py-2 text-center font-semibold ${
                    c.key === "pts" ? "w-11 text-gold-dark" : "w-9"
                  }`}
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
                <td className={`${fijo} left-0 py-2.5 pl-2 font-display text-base text-navy/40`}>
                  {i + 1}
                </td>
                <td
                  className={`${fijo} left-8 py-2.5 pr-2 font-semibold leading-tight text-navy ${
                    completa ? "max-w-[9rem] truncate" : "break-words sm:max-w-[12rem]"
                  }`}
                >
                  {fila.nombre_equipo}
                </td>
                {COLS.map((c) => (
                  <td
                    key={c.key}
                    className={`${visible(c.esencial)} px-1 py-2.5 text-center tabular-nums ${
                      c.key === "pts"
                        ? "font-display text-xl text-gold-dark"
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
      <button
        type="button"
        onClick={() => setCompleta((v) => !v)}
        aria-expanded={completa}
        className="mt-1 w-full rounded-lg py-2 text-xs font-semibold text-gold-dark hover:bg-navy/5 sm:hidden"
      >
        {completa ? "Ver tabla resumida" : "Ver tabla completa (PG, PE, PP, GF, GC)"}
      </button>
    </div>
  );
}
