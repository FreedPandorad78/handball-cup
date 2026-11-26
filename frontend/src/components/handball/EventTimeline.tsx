import type { Equipo, Evento, Jugador } from "../../api/types";
import { TIPO_EVENTO_LABEL } from "../../api/types";
import { EmptyState } from "../ui/EmptyState";
import { Button } from "../ui/Button";

/** Exportado para que otras vistas del acta usen los mismos símbolos. */
export const ICONO: Record<Evento["tipo"], string> = {
  GOL: "⚽",
  TARJETA_AMARILLA: "🟨",
  EXCLUSION_2MIN: "⏱️",
  TARJETA_ROJA: "🟥",
};

export function EventTimeline({
  eventos,
  jugadores = [],
  equipos = [],
  onDelete,
  deletingId,
  orden = "cronologico",
}: {
  eventos: Evento[];
  jugadores?: Jugador[];
  equipos?: Equipo[];
  onDelete?: (id: number) => void;
  deletingId?: number | null;
  /**
   * `cronologico` para leer el partido; `reciente-primero` para la planilla,
   * donde lo que interesa es lo último que se registró.
   */
  orden?: "cronologico" | "reciente-primero";
}) {
  if (eventos.length === 0) {
    return <EmptyState title="Sin eventos" message="Aún no hay jugadas registradas." />;
  }

  const nombreJugador = (id: number | null) =>
    id ? jugadores.find((j) => j.id === id)?.nombre ?? `Jugador #${id}` : null;
  const nombreEquipo = (id: number) =>
    equipos.find((e) => e.id === id)?.nombre ?? `Equipo #${id}`;

  // A igual minuto manda el id: los provisionales son negativos, así que se
  // comparan por el orden en que se registraron dentro de la lista.
  const posicion = new Map(eventos.map((e, i) => [e.id, i]));
  const ordenados = [...eventos].sort((a, b) => {
    const porMinuto = a.minuto - b.minuto;
    const cmp =
      porMinuto !== 0
        ? porMinuto
        : (posicion.get(a.id) ?? 0) - (posicion.get(b.id) ?? 0);
    return orden === "reciente-primero" ? -cmp : cmp;
  });

  return (
    <ul className="space-y-2">
      {ordenados.map((ev) => (
        // id negativo = registrado en la planilla pero todavía no confirmado
        // por el servidor (quedó en la cola de envíos por falta de señal).
        <li
          key={ev.id}
          className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${
            ev.id < 0
              ? "border-dashed border-amber-400 bg-amber-50"
              : "border-navy/5 bg-white"
          }`}
        >
          <span className="flex h-9 w-12 shrink-0 items-center justify-center rounded-md bg-navy font-display text-base text-cream">
            {ev.minuto}'
          </span>
          <span className="text-lg" aria-hidden="true">
            {ICONO[ev.tipo]}
          </span>
          <div className="min-w-0 flex-1">
            <p translate={nombreJugador(ev.jugador_id) ? "no" : undefined} className="truncate text-sm font-semibold text-navy">
              {nombreJugador(ev.jugador_id) ?? TIPO_EVENTO_LABEL[ev.tipo]}
            </p>
            <p className="truncate text-xs text-navy/60">
              <span translate="no">{nombreEquipo(ev.equipo_id)}</span>
              {ev.jugador_id ? ` · ${TIPO_EVENTO_LABEL[ev.tipo]}` : ""}
              {ev.id < 0 && (
                <span className="font-semibold text-amber-700">
                  {" · sin enviar"}
                </span>
              )}
            </p>
          </div>
          {onDelete && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onDelete(ev.id)}
              loading={deletingId === ev.id}
              className="min-h-0 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
              aria-label={`Eliminar evento al minuto ${ev.minuto}`}
            >
              Eliminar
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
