import type { PosicionFila } from "../../api/types";
import { EmptyState } from "../ui/EmptyState";

// Orden convencional de una tabla de posiciones: jugados, ganados, empatados,
// perdidos, goles y puntos.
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

// En el celular la tabla se desliza de lado: posición y equipo quedan fijos a
// la izquierda y los PUNTOS a la derecha, que es lo que más mira el público.
// Desde `sm` cabe entera y nada queda fijo.
//
// Posición y equipo van en UNA sola celda fija. Eran dos, la del equipo pegada
// a `left-8` dando por hecho que la de la posición medía justo 2rem; en el
// celular medía distinto y por la rendija se asomaba la columna PJ («0» entre
// la posición y el nombre) al deslizar del todo a la derecha.
const FIJO = "sticky z-10 bg-white sm:static";
const SOMBRA_IZQ = "shadow-[6px_0_6px_-6px_rgba(15,23,42,0.25)] sm:shadow-none";
const SOMBRA_DER = "shadow-[-6px_0_6px_-6px_rgba(15,23,42,0.25)] sm:shadow-none";

export function StandingsTable({ filas }: { filas: PosicionFila[] }) {
  if (filas.length === 0) {
    return (
      <EmptyState
        title="La tabla todavía no arrancó"
        message="Se calcula con los partidos ya finalizados."
      />
    );
  }

  const claseColumna = (key: string) =>
    key === "pts" ? `${FIJO} right-0 w-12 min-w-[3rem] ${SOMBRA_DER}` : "w-10 min-w-[2.5rem]";

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-navy/10 text-xs uppercase text-navy/60">
              <th className={`${FIJO} left-0 py-2 pl-2 text-left font-semibold ${SOMBRA_IZQ}`}>
                <span className="inline-block w-6" aria-hidden="true">#</span>
                <span className="sr-only">Posición y </span>Equipo
              </th>
              {COLS.map((c) => (
                <th
                  key={c.key}
                  className={`${claseColumna(c.key)} px-1 py-2 text-center font-semibold ${
                    c.key === "pts" ? "text-gold-dark" : ""
                  }`}
                  // Las siglas no se entienden solas; `abbr` las expone al lector
                  // de pantalla y `title` al pasar el cursor.
                  abbr={c.titulo}
                  title={c.titulo}
                  scope="col"
                >
                  {/* Las siglas sin traducir (no caben si se vuelven palabras); el
                      title con el nombre completo sí se traduce. */}
                  <span translate="no">{c.label}</span>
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
                <td
                  className={`${FIJO} left-0 py-2.5 pl-2 pr-2 font-semibold leading-tight text-navy ${SOMBRA_IZQ}`}
                >
                  <div className="flex items-center">
                    <span className="w-6 shrink-0 font-display text-base font-normal text-navy/40">
                      {i + 1}
                    </span>
                    {/* Ancho fijo en el celular: así quedan a la vista varias
                        columnas y el resto se ve deslizando. */}
                    <span translate="no" className="w-[7.5rem] break-words sm:w-auto sm:max-w-[12rem]">
                      {fila.nombre_equipo}
                    </span>
                  </div>
                </td>
                {COLS.map((c) => (
                  <td
                    key={c.key}
                    className={`${claseColumna(c.key)} px-1 py-2.5 text-center tabular-nums ${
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
      <p className="mt-2 text-center text-xs text-navy/50 sm:hidden" aria-hidden="true">
        Desliza la tabla para ver todas las estadísticas →
      </p>
    </div>
  );
}
