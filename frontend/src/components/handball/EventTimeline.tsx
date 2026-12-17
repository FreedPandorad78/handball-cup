import { Fragment } from "react";
import type { Equipo, Evento, Jugador } from "../../api/types";
import { TIPO_EVENTO_LABEL } from "../../api/types";
import { EmptyState } from "../ui/EmptyState";
import { Button } from "../ui/Button";
import { MarcaEvento, useMinutosExclusion } from "./MarcaEvento";
import { minutosParaEquipo, rojaConDosMinutos } from "../../lib/sanciones";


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
  // Lo que dura la roja para el equipo: igual que una exclusión de esta fase.
  const minutosExcl = useMinutosExclusion();
  if (eventos.length === 0) {
    return <EmptyState title="Sin eventos" message="Aún no hay jugadas registradas." />;
  }

  const nombreJugador = (id: number | null) =>
    id ? jugadores.find((j) => j.id === id)?.nombre ?? `Jugador #${id}` : null;
  const nombreEquipo = (id: number) =>
    equipos.find((e) => e.id === id)?.nombre ?? `Equipo #${id}`;

  // Primero la mitad y después el minuto: la mesa a veces anota el 2do tiempo
  // desde 1 («minuto 1 del segundo tiempo»), y por minuto solo quedaba
  // mezclado con el 1ro. Sin mitad (eventos viejos) cuenta como 1er tiempo.
  // A igual minuto manda el id: los provisionales son negativos, así que se
  // comparan por el orden en que se registraron dentro de la lista.
  const mitad = (e: Evento) => (e.tiempo === "SEGUNDO_TIEMPO" ? 1 : 0);
  const posicion = new Map(eventos.map((e, i) => [e.id, i]));
  const ordenados = [...eventos].sort((a, b) => {
    const porMitad = mitad(a) - mitad(b);
    const porMinuto = a.minuto - b.minuto;
    const cmp =
      porMitad !== 0
        ? porMitad
        : porMinuto !== 0
          ? porMinuto
          : (posicion.get(a.id) ?? 0) - (posicion.get(b.id) ?? 0);
    return orden === "reciente-primero" ? -cmp : cmp;
  });

  // Separador de mitades: solo cuando ya hay eventos de los dos tiempos (con
  // uno solo, el rótulo no aporta nada).
  const hayDosMitades = new Set(eventos.map(mitad)).size > 1;
  const rotulo = (e: Evento) => (mitad(e) === 1 ? "2.º tiempo" : "1.er tiempo");

  return (
    <ul className="space-y-2">
      {ordenados.map((ev, i) => (
        <Fragment key={ev.id}>
        {hayDosMitades && (i === 0 || mitad(ordenados[i - 1]) !== mitad(ev)) && (
          <li
            role="separator"
            aria-label={rotulo(ev)}
            className={`flex items-center gap-3 ${i === 0 ? "" : "pt-2"}`}
          >
            <span className="h-px flex-1 bg-navy/15" />
            <span className="heading text-xs uppercase tracking-widest text-navy/60">{rotulo(ev)}</span>
            <span className="h-px flex-1 bg-navy/15" />
          </li>
        )}
        {/* id negativo = registrado en la planilla pero todavía no confirmado
            por el servidor (quedó en la cola de envíos por falta de señal). */}
        <li
          className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${
            ev.id < 0
              ? "border-dashed border-amber-400 bg-amber-50"
              : "border-navy/5 bg-white"
          }`}
        >
          <span className="flex h-9 w-12 shrink-0 items-center justify-center rounded-md bg-navy font-display text-base text-cream">
            {ev.minuto}'
          </span>
          <MarcaEvento tipo={ev.tipo} />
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
              className="min-h-[40px] shrink-0 px-3 text-sm text-red-600 hover:bg-red-50"
              aria-label={`Eliminar evento al minuto ${ev.minuto}`}
            >
              Eliminar
            </Button>
          )}
        </li>
        {rojaConDosMinutos(ev, eventos) && (
          // Consecuencia de la roja, no un evento aparte: no se borra sola
          // (se va al borrar la roja).
          <li className="ml-6 flex items-center gap-3 rounded-lg border border-dashed border-red-200 bg-red-50/60 px-3 py-2">
            <span className="flex h-9 w-12 shrink-0 items-center justify-center rounded-md bg-navy/80 font-display text-base text-cream">
              {ev.minuto}'
            </span>
            <MarcaEvento tipo="EXCLUSION_2MIN" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-navy">{minutosParaEquipo(minutosExcl)}</p>
              <p className="truncate text-xs text-navy/60">
                <span translate="no">{nombreEquipo(ev.equipo_id)}</span>
                {" · por la roja"}
              </p>
            </div>
          </li>
        )}
        </Fragment>
      ))}
    </ul>
  );
}
