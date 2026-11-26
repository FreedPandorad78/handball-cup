import type { Equipo, Evento, Jugador } from "../../api/types";
import { TIPO_EVENTO_LABEL } from "../../api/types";
import { formatFechaHora } from "../../lib/format";
import { EmptyState } from "../ui/EmptyState";
import { ICONO } from "./EventTimeline";

/**
 * Lo que se quitó del acta, con quién lo anotó y quién lo borró.
 *
 * Es la cara visible del borrado lógico: los eventos eliminados siguen en la
 * base, pero sin esta vista el rastro solo se alcanzaba consultando la API a
 * mano. Sirve para una sola cosa —resolver una impugnación al final del
 * torneo— y por eso se muestra aparte y no mezclado con el acta en curso.
 *
 * Deliberadamente NO reutiliza EventTimeline: ese componente lo usan la
 * planilla en vivo y el detalle público, y meterle ramas para un caso de
 * auditoría lo volvería frágil justo donde más caro es romper algo.
 */
export function RastroEliminados({
  eventos,
  jugadores = [],
  equipos = [],
}: {
  /** El acta completa; acá se filtra lo eliminado. */
  eventos: Evento[];
  jugadores?: Jugador[];
  equipos?: Equipo[];
}) {
  // El filtro vive acá y no en quien llama: así nadie puede pasar por error
  // el acta entera y terminar mostrando eventos vigentes como si fueran
  // borrados.
  const eliminados = eventos
    .filter((e) => e.eliminado)
    .sort((a, b) => a.minuto - b.minuto || a.id - b.id);

  if (eliminados.length === 0) {
    return (
      <EmptyState
        title="Sin eliminaciones"
        message="No se quitó ningún evento de esta acta."
      />
    );
  }

  const nombreJugador = (id: number | null) =>
    id ? jugadores.find((j) => j.id === id)?.nombre ?? `Jugador #${id}` : null;
  const nombreEquipo = (id: number) =>
    equipos.find((e) => e.id === id)?.nombre ?? `Equipo #${id}`;

  return (
    <div className="space-y-2">
      <p className="text-xs text-navy/60">
        {eliminados.length} evento{eliminados.length === 1 ? "" : "s"} eliminado
        {eliminados.length === 1 ? "" : "s"}. No cuentan para el marcador ni
        para las estadísticas.
      </p>

      <ul className="space-y-2">
        {eliminados.map((e) => {
          const jugador = nombreJugador(e.jugador_id);
          return (
            <li
              key={e.id}
              className="rounded-lg border border-red-200 bg-red-50/60 px-3 py-2"
            >
              <div className="flex items-baseline gap-2">
                <span aria-hidden="true">{ICONO[e.tipo]}</span>
                <span className="text-sm font-semibold text-navy/70 line-through">
                  {TIPO_EVENTO_LABEL[e.tipo]}
                  {jugador ? ` · ${jugador}` : ""}
                </span>
                <span className="ml-auto shrink-0 text-xs text-navy/50">
                  min {e.minuto}
                </span>
              </div>

              <p translate="no" className="mt-0.5 text-[11px] leading-relaxed text-navy/60">
                {nombreEquipo(e.equipo_id)}
              </p>

              <dl className="mt-1.5 space-y-0.5 border-t border-red-200/70 pt-1.5 text-[11px] leading-relaxed">
                <div className="flex gap-1.5">
                  <dt className="text-navy/50">Anotado por</dt>
                  <dd className="font-semibold text-navy/80">
                    {e.registrado_por ?? "—"}
                    {e.registrado_por_rol ? ` (${e.registrado_por_rol})` : ""}
                  </dd>
                </div>
                <div className="flex gap-1.5">
                  <dt className="text-navy/50">Eliminado por</dt>
                  <dd className="font-semibold text-navy/80">
                    {e.eliminado_por ?? "—"}
                    {e.eliminado_por_rol ? ` (${e.eliminado_por_rol})` : ""}
                    {e.eliminado_en ? ` · ${formatFechaHora(e.eliminado_en)}` : ""}
                  </dd>
                </div>
              </dl>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
