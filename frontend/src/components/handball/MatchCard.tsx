import { Link } from "react-router-dom";
import { textoSerie7m } from "../../lib/serie7m";
import type { Partido } from "../../api/types";
import { CATEGORIA_LABEL } from "../../api/types";
import { formatFecha, formatFechaSinAnio, palabraMasLarga } from "../../lib/format";
import { esFaseDeGrupos, faseLabel } from "../../lib/fases";
import { Card } from "../ui/Card";
import { EstadoBadge } from "../ui/Badge";
import { TeamCrest } from "./TeamCrest";

function nombreEquipo(p: Partido, lado: "local" | "visitante") {
  const equipo = lado === "local" ? p.equipo_local : p.equipo_visitante;
  return equipo?.nombre ?? `Equipo #${p[`equipo_${lado}_id`]}`;
}

/**
 * Sin separación silábica: con `hyphens-auto` Safari partía nombres que cabían
 * enteros en la línea siguiente («COPA-CABANA»). Las palabras muy largas bajan
 * un punto de letra en el celular; `break-words` queda solo como último recurso.
 */
function claseNombre(nombre: string) {
  const largo = palabraMasLarga(nombre);
  const tam = largo >= 14 ? "text-[10px]" : largo >= 12 ? "text-[11px]" : "text-xs";
  return `max-w-full break-words ${tam} font-semibold leading-tight text-navy sm:text-sm`;
}

export function MatchCard({
  partido,
  highlight = false,
  clickable,
  desde,
}: {
  partido: Partido;
  highlight?: boolean;
  /** Enlaza al detalle. Por defecto solo los finalizados son clicables. */
  clickable?: boolean;
  /**
   * Ruta desde la que se abre el detalle (p. ej. "/agenda"). El detalle la usa
   * para que el botón de volver lleve a donde estabas, no siempre al fixture.
   */
  desde?: string;
}) {
  // El backend expone marcador_visible: el público ve el marcador en vivo
  // (EN_CURSO) y al finalizar; antes de empezar, «VS».
  const mostrarMarcador =
    partido.marcador_visible && partido.goles_local !== null;
  const enVivo = partido.estado === "EN_CURSO";
  const finalizado = partido.estado === "FINALIZADO";
  // En vivo también abre el detalle: ahí se sigue el minuto a minuto.
  const linkable = clickable ?? (finalizado || enVivo);
  // Fase final (semis, final, 3.º y 5.º puesto): tarjeta especial, dorada. La
  // final, además, con trofeo y encabezado dorado.
  const faseFinal = !esFaseDeGrupos(partido.fase);
  const esFinal = (partido.fase ?? "").trim().toUpperCase() === "FINAL";

  const contenido = (
    <Card
      className={`flex h-full flex-col overflow-hidden ${
        highlight ? "ring-2 ring-gold" : faseFinal ? "ring-1 ring-gold/70" : ""
      } ${faseFinal ? "bg-gradient-to-b from-white to-gold/10" : ""} ${esFinal ? "final-card" : ""} ${
        linkable ? "transition-transform hover:-translate-y-0.5 hover:ring-2 hover:ring-gold" : ""
      }`}
    >
      {faseFinal ? (
        <div
          className={`flex items-center justify-between gap-2 px-4 py-2 text-xs ${
            esFinal ? "final-encabezado bg-gradient-to-r from-gold-dark via-gold to-gold-dark text-navy" : "bg-navy text-cream/70"
          }`}
        >
          <span className="line-clamp-2 min-w-0 leading-snug">
            <span
              className={`heading mr-2 text-sm tracking-widest ${esFinal ? "text-navy" : "text-gold"}`}
            >
              {esFinal ? (
                <>
                  <span className="final-trofeo" aria-hidden="true">🏆</span>{" "}
                </>
              ) : (
                "★ "
              )}
              {faseLabel(partido.fase)}
            </span>
            <span className="font-semibold uppercase tracking-wide">{CATEGORIA_LABEL[partido.categoria]}</span>
          </span>
          {/* Fondo claro: la insignia de estado está pensada para fondo claro. */}
          <span className="shrink-0 rounded-full bg-cream">
            <EstadoBadge estado={partido.estado} />
          </span>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 border-b border-navy/5 bg-cream/60 px-4 py-2 text-xs text-navy/60">
          <span className="line-clamp-2 min-w-0 font-semibold uppercase leading-snug tracking-wide">
            {CATEGORIA_LABEL[partido.categoria]}
            {partido.fase ? ` · ${faseLabel(partido.fase)}` : ""}
          </span>
          <EstadoBadge estado={partido.estado} />
        </div>
      )}

      {/* flex-1: si la tarjeta del lado es más alta (nombres en dos líneas),
          el espacio sobrante queda acá y la barra del MVP sigue pegada abajo. */}
      <div className="flex flex-1 items-center gap-2 px-4 py-4 sm:gap-3">
        <div className="flex min-w-0 flex-1 flex-col items-center gap-2 text-center">
          <TeamCrest
            nombre={nombreEquipo(partido, "local")}
            logoUrl={partido.equipo_local?.logo_url}
            color={partido.equipo_local?.color}
          />
          <span translate="no" className={claseNombre(nombreEquipo(partido, "local"))}>
            {nombreEquipo(partido, "local")}
          </span>
        </div>

        {/* El centro mide lo que el marcador y la fecha: la cancha se recorta a
            ese ancho en vez de estirarlo y dejar sin lugar a los nombres. */}
        <div className="flex min-w-0 shrink-0 flex-col items-center px-1 text-center">
          {/* En vivo el aviso ya lo da la insignia de arriba («En vivo»). */}
          {mostrarMarcador ? (
            <span translate="no" className="heading text-3xl text-navy">
              {partido.goles_local}
              <span className="mx-1 text-navy/30">:</span>
              {partido.goles_visitante}
            </span>
          ) : enVivo ? (
            <span className="heading text-xl text-red-600">En vivo</span>
          ) : (
            <span className={`heading text-2xl ${esFinal ? "final-vs" : "text-navy/40"}`}>VS</span>
          )}
          <span className="mt-1 whitespace-nowrap text-xs text-navy/60">
            <span className="sm:hidden">{formatFechaSinAnio(partido.fecha)}</span>
            <span className="hidden sm:inline">{formatFecha(partido.fecha)}</span> ·{" "}
            {partido.hora}
          </span>
          {partido.cancha && (
            // Hasta tres líneas: en celulares pequeños «Coliseo Hermano Gumer»
            // quedaba en «Coliseo Her…» y no se sabía en qué cancha era.
            <span
              className="line-clamp-3 w-0 min-w-full break-words text-xs leading-tight text-navy/50"
              title={partido.cancha}
            >
              {partido.cancha}
            </span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col items-center gap-2 text-center">
          <TeamCrest
            nombre={nombreEquipo(partido, "visitante")}
            logoUrl={partido.equipo_visitante?.logo_url}
            color={partido.equipo_visitante?.color}
          />
          <span translate="no" className={claseNombre(nombreEquipo(partido, "visitante"))}>
            {nombreEquipo(partido, "visitante")}
          </span>
        </div>
      </div>
      {mostrarMarcador && textoSerie7m(partido) && (
        <p className="border-t border-navy/10 px-4 py-1 text-center text-xs font-semibold text-navy/70">
          {textoSerie7m(partido)}
        </p>
      )}
      {finalizado && partido.mvp && (
        <div className="flex items-center justify-center gap-2 border-t border-gold/30 bg-navy px-4 py-1.5 text-xs text-cream">
          <span className="font-display text-sm tracking-widest text-gold">★ MVP</span>
          <span translate="no" className="truncate font-semibold">
            {partido.mvp.nombre}
          </span>
        </div>
      )}
    </Card>
  );

  // Enlace al detalle (siempre para finalizados; opcional en fixture).
  if (linkable) {
    return (
      <Link
        to={`/partidos/${partido.id}`}
        state={desde ? { desde } : undefined}
        className="block rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
        aria-label={`Ver detalle de ${nombreEquipo(partido, "local")} vs ${nombreEquipo(partido, "visitante")}`}
      >
        {contenido}
      </Link>
    );
  }

  return contenido;
}
