import type { EquipoDetalle, MvpPartido } from "../../api/types";
import { camiseta } from "../../lib/format";
import { TeamCrest } from "./TeamCrest";

/**
 * El MVP del partido en la página pública: la tarjeta que se comparte.
 * Fondo navy con brillo dorado, rayos que giran despacio y un destello que
 * cruza la tarjeta. Con «reducir movimiento» queda quieta (ver globals.css).
 */
export function MvpDestacado({
  mvp,
  equipo,
  femenina = false,
}: {
  mvp: MvpPartido;
  equipo: EquipoDetalle;
  /** Categorías femeninas: «Jugadora más valiosa». */
  femenina?: boolean;
}) {
  const goles = mvp.goles ?? 0;

  return (
    <section
      aria-label={`MVP del partido: ${mvp.nombre}, de ${equipo.nombre}`}
      className="mvp-entrada relative isolate overflow-hidden rounded-2xl bg-navy px-5 py-7 text-cream shadow-card sm:px-8 sm:py-9"
    >
      {/* Fondo: rayos dorados girando detrás del jugador + halo. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="mvp-rayos absolute left-1/2 top-1/2 h-[220%] w-[220%] -translate-x-1/2 -translate-y-1/2 opacity-[0.13] sm:left-[22%]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(200,168,75,0.35),transparent_60%)] sm:bg-[radial-gradient(ellipse_at_22%_50%,rgba(200,168,75,0.35),transparent_55%)]" />
        <span className="absolute -right-4 -top-6 select-none font-display text-[9rem] leading-none text-cream/[0.04] sm:text-[13rem]">
          MVP
        </span>
        <div className="mvp-destello absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent" />
        {/* Franja con el color del equipo */}
        <div className="absolute inset-x-0 bottom-0 h-1.5" style={{ backgroundColor: equipo.color }} />
      </div>

      <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:gap-8 sm:text-left">
        {/* Medallón: la foto del jugador o su dorsal */}
        <div className="relative shrink-0">
          <div className="mvp-medallon flex h-32 w-32 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#f3dc8b] via-gold to-gold-dark p-1 sm:h-36 sm:w-36">
            <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-navy">
              {mvp.foto_url ? (
                <img src={mvp.foto_url} alt="" className="h-full w-full object-cover" />
              ) : (
                <span translate="no" className="font-display text-6xl leading-none text-gold sm:text-7xl">
                  {camiseta(mvp.numero_camiseta)}
                </span>
              )}
            </div>
          </div>
          <span
            aria-hidden="true"
            className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gold px-3 py-0.5 font-display text-lg leading-tight tracking-widest text-navy shadow"
          >
            ★ MVP ★
          </span>
        </div>

        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">
            {femenina ? "Jugadora más valiosa" : "Jugador más valioso"}
          </p>
          <p translate="no" className="mvp-nombre mt-1 break-words font-display text-5xl leading-[0.9] sm:text-6xl">
            {mvp.nombre}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 sm:justify-start">
            <span className="inline-flex items-center gap-2">
              <TeamCrest nombre={equipo.nombre} logoUrl={equipo.logo_url} color={equipo.color} size="sm" />
              <span translate="no" className="text-sm font-semibold text-cream/80">
                {equipo.nombre}
              </span>
            </span>
            {mvp.numero_camiseta != null && mvp.foto_url && (
              <span className="rounded-full border border-cream/20 px-2.5 py-0.5 text-xs font-semibold text-cream/70">
                #{mvp.numero_camiseta}
              </span>
            )}
            {goles > 0 && (
              <span className="rounded-full bg-gold/15 px-2.5 py-0.5 text-xs font-semibold text-gold">
                {goles} {goles === 1 ? "gol" : "goles"}
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
