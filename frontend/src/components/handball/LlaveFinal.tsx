import { Link } from "react-router-dom";
import type { Categoria, Partido } from "../../api/types";
import { armarLlave, type Casilla, type Lado } from "../../lib/llave";

/**
 * Dibujo de la fase final de una categoría: semifinales → final, y abajo
 * tercer y quinto puesto. Es ilustrativo: mientras los partidos no existen
 * muestra de dónde sale cada equipo, y se va llenando solo con los cruces y
 * los resultados.
 *
 * Pensado primero para el celular (90 % del público): dos columnas angostas,
 * nombres en dos líneas como máximo y los conectores dibujados con bordes.
 */
export function LlaveFinal({
  categoria,
  partidos,
  titulo = "Fase final",
  desde = "/fixture",
}: {
  categoria: Categoria;
  partidos: Partido[];
  titulo?: string;
  /** Página a la que vuelve el detalle del partido. */
  desde?: string;
}) {
  const llave = armarLlave(categoria, partidos);

  return (
    <section aria-label="Llave de la fase final" className="rounded-xl bg-white p-3 shadow-card sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="heading text-lg text-navy">{titulo}</h3>
        {llave.campeon && (
          <span className="rounded-full bg-gold/20 px-3 py-1 text-xs font-semibold text-navy">
            🏆 Campeón: <span translate="no">{llave.campeon}</span>
          </span>
        )}
      </div>

      {llave.semis ? (
        <div className="grid grid-cols-[minmax(0,1fr)_20px_minmax(0,1fr)] items-stretch sm:grid-cols-[minmax(0,1fr)_32px_minmax(0,1fr)]">
          <div className="flex flex-col justify-center gap-4">
            <CasillaPartido desde={desde} c={llave.semis[0]} />
            <CasillaPartido desde={desde} c={llave.semis[1]} />
          </div>
          {/* Conector: corchete entre las dos semis y línea hacia la final. */}
          <div className="relative" aria-hidden="true">
            <div className="absolute bottom-1/4 left-0 top-1/4 w-1/2 rounded-r-md border-y-2 border-r-2 border-navy/20" />
            <div className="absolute left-1/2 right-0 top-1/2 border-t-2 border-navy/20" />
          </div>
          <div className="flex flex-col justify-center">
            <CasillaPartido desde={desde} c={llave.final} destacada />
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-sm">
          <CasillaPartido desde={desde} c={llave.final} destacada />
        </div>
      )}

      <div className={`mt-4 grid gap-3 ${llave.quinto ? "grid-cols-2" : "mx-auto max-w-sm grid-cols-1"}`}>
        <CasillaPartido desde={desde} c={llave.tercer} />
        {llave.quinto && <CasillaPartido desde={desde} c={llave.quinto} />}
      </div>
    </section>
  );
}

function CasillaPartido({ c, destacada = false, desde }: { c: Casilla; destacada?: boolean; desde: string }) {
  const enVivo = c.partido?.estado === "EN_CURSO";
  const cuerpo = (
    <div
      className={`overflow-hidden rounded-lg border ${
        destacada ? "border-gold bg-gold/5" : enVivo ? "border-red-400" : "border-navy/10"
      } ${c.partido ? "transition-colors hover:border-gold" : ""}`}
    >
      {/* En el celular la hora va debajo del título: lado a lado se cortaba
          («SEMIFINA…»). */}
      <div className="flex flex-col gap-0.5 border-b border-navy/5 bg-cream/60 px-2 py-1 sm:flex-row sm:items-center sm:justify-between sm:gap-1">
        <span className="truncate text-[10px] font-semibold uppercase tracking-wide text-navy/70 sm:text-xs">
          {c.titulo}
        </span>
        {enVivo ? (
          <span className="flex shrink-0 items-center gap-1 text-[10px] font-semibold uppercase text-red-600">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-600" />
            En vivo
          </span>
        ) : (
          <span className="shrink-0 text-[10px] text-navy/50 sm:text-xs">{c.cuando}</span>
        )}
      </div>
      <FilaEquipo lado={c.local} />
      <FilaEquipo lado={c.visitante} />
    </div>
  );

  return c.partido ? (
    <Link
      to={`/partidos/${c.partido.id}`}
      state={{ desde }}
      className="block rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
    >
      {cuerpo}
    </Link>
  ) : (
    cuerpo
  );
}

function FilaEquipo({ lado }: { lado: Lado }) {
  return (
    <div className="flex items-center gap-1.5 px-2 py-1.5">
      <span
        className="h-2.5 w-2.5 shrink-0 rounded-full"
        style={{ backgroundColor: lado.pendiente ? "transparent" : lado.color || "#0f1923" }}
        aria-hidden="true"
      />
      <span
        translate={lado.pendiente ? undefined : "no"}
        className={`line-clamp-2 min-w-0 flex-1 break-words text-xs leading-tight sm:text-sm ${
          lado.pendiente ? "italic text-navy/40" : lado.ganador ? "font-bold text-navy" : "text-navy"
        }`}
      >
        {lado.nombre}
      </span>
      {lado.goles != null && (
        <span className={`shrink-0 font-display text-sm tabular-nums ${lado.ganador ? "text-navy" : "text-navy/50"}`}>
          {lado.goles}
        </span>
      )}
    </div>
  );
}
