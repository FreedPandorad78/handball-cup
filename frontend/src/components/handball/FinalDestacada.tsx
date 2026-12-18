import type { EquipoDetalle } from "../../api/types";
import { TeamCrest } from "./TeamCrest";

/**
 * Portada de la página de una FINAL, en la línea de la tarjeta del MVP: fondo
 * navy, rayos dorados que giran, halo, destello que cruza y un medallón con
 * el trofeo. Cuando termina, presenta al campeón.
 * Con «reducir movimiento» queda quieta (mismas clases mvp-* de globals.css).
 */
export function FinalDestacada({
  categoria,
  campeon,
}: {
  categoria: string;
  /** El equipo campeón, cuando la final ya terminó. */
  campeon?: EquipoDetalle | null;
}) {
  return (
    <section
      aria-label={campeon ? `Final de ${categoria}: campeón ${campeon.nombre}` : `Gran final de ${categoria}`}
      className="mvp-entrada relative isolate overflow-hidden rounded-2xl bg-navy px-5 py-8 text-center text-cream shadow-card ring-2 ring-gold sm:py-10"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="mvp-rayos absolute left-1/2 top-[38%] h-[260%] w-[260%] -translate-x-1/2 -translate-y-1/2 opacity-[0.16]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_35%,rgba(200,168,75,0.45),transparent_62%)]" />
        <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 select-none font-display text-[8rem] leading-none text-cream/[0.04] sm:text-[12rem]">
          FINAL
        </span>
        <div className="mvp-destello absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-1.5 bg-gradient-to-r from-gold-dark via-[#f3dc8b] to-gold-dark" />
      </div>

      {/* Medallón dorado con el trofeo */}
      <div className="mvp-medallon mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-[#f3dc8b] via-gold to-gold-dark p-1 sm:h-28 sm:w-28">
        <div className="flex h-full w-full items-center justify-center rounded-full bg-navy">
          <Trofeo className="h-12 w-12 text-gold sm:h-14 sm:w-14" />
        </div>
      </div>

      {campeon ? (
        <>
          <p className="mt-5 text-xs font-semibold uppercase tracking-[0.35em] text-gold">
            Campeón · {categoria}
          </p>
          <div className="mt-2 flex items-center justify-center gap-3">
            <TeamCrest nombre={campeon.nombre} logoUrl={campeon.logo_url} color={campeon.color} />
            <p translate="no" className="final-titulo break-words font-display text-4xl leading-[0.95] sm:text-6xl">
              {campeon.nombre}
            </p>
          </div>
        </>
      ) : (
        <>
          <p className="final-titulo mt-5 font-display text-5xl leading-none tracking-[0.12em] sm:text-7xl">
            GRAN FINAL
          </p>
          <p className="mt-2 text-xs font-semibold uppercase tracking-[0.35em] text-cream/70">{categoria}</p>
        </>
      )}
    </section>
  );
}

function Trofeo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M7 3h10v2h3.5a.5.5 0 0 1 .5.5V8a4 4 0 0 1-4 4h-.35A5.5 5.5 0 0 1 13 14.9V17h3a1 1 0 0 1 1 1v2H7v-2a1 1 0 0 1 1-1h3v-2.1A5.5 5.5 0 0 1 7.35 12H7a4 4 0 0 1-4-4V5.5a.5.5 0 0 1 .5-.5H7V3Zm10 4v3a2 2 0 0 0 2-2V7h-2ZM5 7v1a2 2 0 0 0 2 2V7H5Z" />
    </svg>
  );
}
