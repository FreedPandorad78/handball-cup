import { Fragment, useState } from "react";
import { textoSerie7m } from "../../lib/serie7m";
import { Link, useLocation, useParams } from "react-router-dom";
import { partidosApi } from "../../api/partidosApi";
import type {
  FilaJugador,
  PartidoDetalle,
  PlantelItem,
  TimelineItem,
} from "../../api/types";
import { CATEGORIA_LABEL, TIPO_EVENTO_LABEL } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { camiseta, formatFechaLarga, palabraMasLarga } from "../../lib/format";
import { Card } from "../../components/ui/Card";
import { EstadoBadge } from "../../components/ui/Badge";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { TeamCrest } from "../../components/handball/TeamCrest";
import { useAutoRefresco } from "../../hooks/useAutoRefresco";
import { esFaseDeGrupos, faseLabel, minutosExclusion } from "../../lib/fases";
import { MarcaEvento, MinutosExclusionContext } from "../../components/handball/MarcaEvento";
import { MvpDestacado } from "../../components/handball/MvpDestacado";
import { FinalDestacada } from "../../components/handball/FinalDestacada";
import { resultado } from "../../lib/llave";
import { minutosParaEquipo, rojaConDosMinutos } from "../../lib/sanciones";


// Rutas desde las que se puede llegar al detalle. Si se entra por enlace
// directo (sin estado de navegación) se vuelve al fixture, como antes.
//
// Incluye las rutas de admin/staff a propósito: el detalle es una página
// pública, así que quien entra desde el panel sale del layout administrativo y
// sin esto quedaba varado en el sitio público.
const ORIGENES: Record<string, string> = {
  "/agenda": "Volver a la agenda",
  "/fixture": "Volver al fixture",
  "/": "Volver al inicio",
  "/admin/partidos": "Volver a partidos",
  "/admin/dashboard": "Volver al panel",
  "/admin/planilla": "Volver a la planilla",
  "/staff/planilla": "Volver a la planilla",
};

export function PartidoDetallePage() {
  const { id } = useParams();
  const location = useLocation();
  const desde = (location.state as { desde?: string } | null)?.desde;
  const volverA = desde && ORIGENES[desde] ? desde : "/fixture";
  const volverLabel = ORIGENES[volverA] ?? "Volver al fixture";
  const partidoId = Number(id);
  const { data, loading, error, reload, refrescar } = useAsync(
    () => partidosApi.detalle(partidoId),
    [partidoId],
  );

  // Un acta cerrada ya no cambia: no tiene sentido seguir consultándola.
  useAutoRefresco(refrescar, {
    intervalo: 20_000,
    activo: data?.estado !== "FINALIZADO",
  });

  if (loading) return <LoadingState />;
  // Un partido inexistente es un 404: reintentar siempre va a fallar, así que
  // solo se ofrece la salida. Cualquier otro error sí puede ser transitorio.
  const noExiste = /no encontrado|not found/i.test(error ?? "");
  if (error)
    return (
      <ErrorState
        message={noExiste ? "Este partido no existe o fue eliminado." : error}
        onRetry={noExiste ? undefined : reload}
        volverA={volverA}
        volverLabel={volverLabel}
      />
    );
  if (!data) return null;

  const d = data;
  const full = d.disponible;
  // Fase final: franja con la fase en dorado y marcador con borde dorado,
  // igual que las tarjetas del fixture. La final, con franja dorada y trofeo.
  const faseFinal = !esFaseDeGrupos(d.contexto.fase);
  const esFinal = (d.contexto.fase ?? "").trim().toUpperCase() === "FINAL";
  const ganadorFinal = esFinal ? resultado(d.partido)?.ganador : undefined;
  const campeon = ganadorFinal ? d.equipos[ganadorFinal] : null;

  return (
    // 1' o 2' en las marcas de exclusión, según la fase (reglamento, punto 16).
    <MinutosExclusionContext.Provider value={minutosExclusion(d.contexto.fase)}>
    <div className="space-y-4">
      {/* 1. Barra de contexto */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={volverA}
          className="text-sm font-semibold text-gold-dark hover:underline"
        >
          ← {volverLabel}
        </Link>
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold uppercase tracking-widest text-navy/50">
            {CATEGORIA_LABEL[d.contexto.categoria]}
            {d.contexto.fase ? ` · ${faseLabel(d.contexto.fase)}` : ""}
          </span>
          <EstadoBadge estado={d.estado} />
        </div>
      </div>

      {/* La final tiene portada propia, en la línea de la del MVP. */}
      {esFinal && <FinalDestacada categoria={CATEGORIA_LABEL[d.contexto.categoria]} campeon={campeon} />}

      {/* 2. Bloque encabezado (franja navy) */}
      <Card className={`overflow-hidden ${faseFinal ? "ring-2 ring-gold" : ""}`}>
        {faseFinal && !esFinal && (
          <div
            className={`px-5 py-2 text-center ${
              esFinal ? "bg-gradient-to-r from-gold-dark via-gold to-gold-dark text-navy" : "bg-navy text-gold"
            }`}
          >
            <p className="heading text-xl tracking-[0.2em]">
              {esFinal ? "🏆 " : "★ "}
              {faseLabel(d.contexto.fase)}
              {esFinal ? "" : " ★"}
            </p>
            <p className={`text-xs font-semibold uppercase tracking-widest ${esFinal ? "text-navy/70" : "text-cream/60"}`}>
              {CATEGORIA_LABEL[d.contexto.categoria]}
            </p>
          </div>
        )}
        <div className={`bg-navy px-5 py-4 text-center text-cream ${faseFinal && !esFinal ? "border-t border-gold/30" : ""}`}>
          <p className="heading text-3xl leading-none">
            {d.encabezado.hora ?? "--:--"}
          </p>
          {d.encabezado.cancha && (
            <p className="mt-1 text-sm text-cream/70">{d.encabezado.cancha}</p>
          )}
          {d.encabezado.fecha && (
            <p className="text-xs text-cream/50">
              {formatFechaLarga(d.encabezado.fecha)}
            </p>
          )}
        </div>
        {d.encabezado.arbitros.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-navy/90 px-5 py-2 text-xs text-cream/70">
            <span className="uppercase tracking-wide text-gold">Árbitros:</span>
            {d.encabezado.arbitros.map((a) => (
              <span translate="no" key={a.id}>{a.nombre}</span>
            ))}
          </div>
        )}
      </Card>

      {/* 3. Marcador principal */}
      <Card
        className={`px-3 py-5 sm:p-6 ${faseFinal ? "bg-gradient-to-b from-white to-gold/15 ring-1 ring-gold/70" : ""}`}
      >
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-1 sm:gap-3">
          <TeamLado
            nombre={d.equipos.local.nombre}
            logoUrl={d.equipos.local.logo_url}
            color={d.equipos.local.color}
          />
          <div className="flex flex-col items-center px-1">
            {d.marcador.visible && d.marcador.final ? (
              <span translate="no" className="heading text-4xl leading-none text-navy sm:text-5xl">
                {d.marcador.final.local}
                <span className="mx-1 text-navy/30 sm:mx-2">:</span>
                {d.marcador.final.visitante}
              </span>
            ) : (
              // La hora ya está en la franja de arriba: aquí va «VS», como en
              // las tarjetas del fixture (antes la hora salía dos veces).
              <span className="heading text-3xl leading-none text-navy/40">VS</span>
            )}
            {d.marcador.visible && textoSerie7m(d.partido) && (
              <span className="mt-1.5 rounded-full bg-gold/15 px-2.5 py-0.5 text-center text-xs font-semibold text-navy">
                {textoSerie7m(d.partido)}
              </span>
            )}
            <div className="mt-2">
              <EstadoBadge estado={d.estado} />
            </div>
          </div>
          <TeamLado
            nombre={d.equipos.visitante.nombre}
            logoUrl={d.equipos.visitante.logo_url}
            color={d.equipos.visitante.color}
          />
        </div>
      </Card>

      {!full ? (
        <PlantelesPreview
          local={d.equipos.local.plantel}
          visitante={d.equipos.visitante.plantel}
          nombreLocal={d.equipos.local.nombre}
          nombreVisitante={d.equipos.visitante.nombre}
          mensaje={
            d.estado === "EN_CURSO"
              ? "El marcador y las estadísticas se publican al finalizar el partido."
              : "Este partido aún no comienza."
          }
        />
      ) : (
        <>
          {/* MVP: lo primero después del marcador. */}
          {d.mvp && (
            <MvpDestacado
              mvp={d.mvp}
              equipo={d.mvp.equipo_lado === "visitante" ? d.equipos.visitante : d.equipos.local}
              femenina={d.contexto.categoria.endsWith("FEMENINO")}
            />
          )}

          {/* 4. Franja de totales por equipo */}
          {d.totales && (
            /* En el celular van apilados: lado a lado, cada columna de las 4
               medía ~37 px y las etiquetas se montaban unas sobre otras. */
            <Card className="grid grid-cols-1 divide-y divide-navy/10 p-4 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              <TotalesMitad
                nombre={d.equipos.local.nombre}
                totales={d.totales.local}
                align="left"
              />
              <TotalesMitad
                nombre={d.equipos.visitante.nombre}
                totales={d.totales.visitante}
                align="right"
              />
            </Card>
          )}

          {/* 5. SCORE por tiempo */}
          {d.score_por_tiempo && (
            <Card className="p-4">
              <ScorePorTiempo score={d.score_por_tiempo} />
            </Card>
          )}

          {/* 6. Estadísticas por jugador */}
          <EstadisticasJugadores detalle={d} />

          {/* 7. Timeline */}
          <section>
            <h2 className="heading mb-2 text-2xl text-navy">Minuto a minuto</h2>
            <TimelineDetalle detalle={d} />
          </section>

          {/* Metadata del acta */}
          {d.metadata && (
            <Card className="p-4 text-sm">
              <p className="text-navy">
                <span className="text-navy/50">Planillero: </span>
                {d.metadata.planillero_nombre ?? "—"}
              </p>
              {d.metadata.observaciones && (
                <p className="mt-1 text-navy">
                  <span className="text-navy/50">Observaciones: </span>
                  {d.metadata.observaciones}
                </p>
              )}
            </Card>
          )}
        </>
      )}
    </div>
    </MinutosExclusionContext.Provider>
  );
}

function TeamLado({
  nombre,
  logoUrl,
  color,
}: {
  nombre: string;
  logoUrl: string | null;
  color?: string | null;
}) {
  const largo = palabraMasLarga(nombre);
  return (
    <div className="flex min-w-0 flex-col items-center gap-2 text-center">
      <TeamCrest nombre={nombre} logoUrl={logoUrl} color={color} size="lg" />
      {/* Palabras largas («CONQUISTADORES») con letra más chica en el celular,
          para no partirlas a la mitad. */}
      <span translate="no"
        className={`max-w-full break-words font-semibold leading-tight text-navy sm:text-sm ${
          largo >= 14
            ? "text-[10px]"
            : largo >= 12
              ? "text-[11px]"
              : largo >= 10
                ? "text-xs"
                : "text-sm"
        }`}
      >
        {nombre}
      </span>
    </div>
  );
}

function TotalesMitad({
  nombre,
  totales,
  align,
}: {
  nombre: string;
  totales: {
    amonestaciones: number;
    exclusiones_2min: number;
    descalificaciones: number;
    goles: number;
  };
  align: "left" | "right";
}) {
  const items = [
    { tipo: "TARJETA_AMARILLA", label: "Amonest.", value: totales.amonestaciones },
    { tipo: "EXCLUSION_2MIN", label: "Exclus.", value: totales.exclusiones_2min },
    { tipo: "TARJETA_ROJA", label: "Descal.", value: totales.descalificaciones },
    { tipo: "GOL", label: "Goles", value: totales.goles },
  ] as const;
  return (
    <div className={align === "left" ? "pb-3 sm:pb-0 sm:pr-3" : "pt-3 sm:pt-0 sm:pl-3"}>
      <p translate="no"
        className={`mb-2 truncate text-xs font-semibold uppercase text-navy/50 ${
          align === "right" ? "sm:text-right" : ""
        }`}
      >
        {nombre}
      </p>
      <div className="grid grid-cols-4 gap-1">
        {items.map((it) => (
          <div key={it.label} className="text-center">
            <div className="flex h-5 items-center justify-center">
              <MarcaEvento tipo={it.tipo} />
            </div>
            <div className="heading text-2xl text-navy">{it.value}</div>
            <div className="break-words text-[11px] uppercase leading-tight text-navy/50">
              {it.label}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ScorePorTiempo({
  score,
}: {
  score: {
    primer_tiempo: { local: number; visitante: number };
    segundo_tiempo: { local: number; visitante: number };
  };
}) {
  const fila = (label: string, l: number, v: number) => (
    <div className="flex items-center justify-between py-2">
      <span className="heading w-10 text-center text-2xl text-navy">{l}</span>
      <span className="text-xs font-semibold uppercase tracking-wide text-navy/50">
        {label}
      </span>
      <span className="heading w-10 text-center text-2xl text-navy">{v}</span>
    </div>
  );
  return (
    <div className="divide-y divide-navy/5">
      {fila("Primer tiempo", score.primer_tiempo.local, score.primer_tiempo.visitante)}
      {fila("Segundo tiempo", score.segundo_tiempo.local, score.segundo_tiempo.visitante)}
    </div>
  );
}

function EstadisticasJugadores({ detalle }: { detalle: PartidoDetalle }) {
  const [tab, setTab] = useState<"local" | "visitante">("local");
  const equipo = tab === "local" ? detalle.equipos.local : detalle.equipos.visitante;
  const filas = detalle.estadisticas_jugadores[tab] as FilaJugador[];
  const totales =
    detalle.totales && (tab === "local" ? detalle.totales.local : detalle.totales.visitante);

  return (
    <section>
      <h2 className="heading mb-2 text-2xl text-navy">Jugadores</h2>
      {/* Tabs lado a lado (no se apilan en móvil) */}
      <div className="mb-3 grid grid-cols-2 gap-2">
        {(["local", "visitante"] as const).map((t) => {
          const eq = t === "local" ? detalle.equipos.local : detalle.equipos.visitante;
          const active = tab === t;
          return (
            <button translate="no"
              key={t}
              onClick={() => setTab(t)}
              aria-pressed={active}
              className={`truncate rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                active ? "bg-navy text-cream" : "bg-white text-navy/70 hover:bg-navy/10"
              }`}
            >
              {eq.nombre}
            </button>
          );
        })}
      </div>

      <Card className="overflow-hidden">
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr className="border-b border-navy/10 bg-cream/60 text-xs uppercase text-navy/50">
              <th className="w-9 py-2 text-center font-semibold">#</th>
              <th className="py-2 pl-1 text-left font-semibold">Jugador</th>
              <th className="w-9 py-2 text-center font-semibold" scope="col" abbr="Amonestaciones" title="Amonestaciones"><span translate="no">A</span></th>
              <th className="w-9 py-2 text-center font-semibold" scope="col" abbr="Exclusiones" title="Exclusiones"><span translate="no">{minutosExclusion(detalle.contexto.fase)}'</span></th>
              <th className="w-9 py-2 text-center font-semibold" scope="col" abbr="Descalificaciones" title="Descalificaciones"><span translate="no">D</span></th>
              <th className="w-9 py-2 text-center font-semibold" scope="col" abbr="Goles" title="Goles"><span translate="no">G</span></th>
            </tr>
          </thead>
          <tbody>
            {totales && (
              <tr className="border-b border-navy/10 bg-gold/10 text-navy">
                <td />
                <td className="py-1.5 pl-1 text-xs font-bold uppercase text-navy/60">
                  Totales · <span translate="no">{equipo.nombre}</span>
                </td>
                <Num v={totales.amonestaciones} bold />
                <Num v={totales.exclusiones_2min} bold />
                <Num v={totales.descalificaciones} bold />
                <Num v={totales.goles} bold gold />
              </tr>
            )}
            {filas.map((f) => (
              <tr key={f.jugador_id} className="border-b border-navy/5 last:border-0">
                <td
                  className={`py-2 text-center font-display text-base ${
                    f.descalificado ? "text-red-600" : "text-navy/60"
                  }`}
                >
                  {camiseta(f.numero_camiseta)}
                </td>
                <td translate="no"
                  className={`truncate py-2 pl-1 ${
                    f.descalificado
                      ? "text-navy/50 line-through"
                      : "font-medium text-navy"
                  }`}
                >
                  {f.nombre}
                </td>
                <Num v={f.amonestaciones} />
                <Num v={f.exclusiones_2min} />
                <Num v={f.descalificaciones} />
                <Num v={f.goles} gold />
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {/* Leyenda visible: `title` solo funciona con el cursor encima, y esto se
          consulta sobre todo desde el celular. */}
      <p className="mt-2 text-xs text-navy/50">
        <strong className="font-semibold text-navy/70">A</strong> amonestaciones ·{" "}
        <strong className="font-semibold text-navy/70">{minutosExclusion(detalle.contexto.fase)}'</strong> exclusiones ·{" "}<strong className="font-semibold text-navy/70">D</strong>{" "}
        descalificaciones · <strong className="font-semibold text-navy/70">G</strong> goles
      </p>
    </section>
  );
}

function Num({
  v,
  bold = false,
  gold = false,
}: {
  v: number;
  bold?: boolean;
  gold?: boolean;
}) {
  const cls =
    v === 0
      ? "text-navy/25"
      : gold
        ? "font-bold text-gold-dark"
        : "font-bold text-navy";
  return <td className={`py-2 text-center text-base tabular-nums ${bold ? "font-bold" : ""} ${cls}`}>{v}</td>;
}

/**
 * Minuto a minuto a dos columnas: local a la izquierda, visitante a la derecha,
 * con el minuto en un riel central.
 *
 * Antes era una lista de tarjetas a ancho completo, dos líneas cada una y
 * repitiendo el nombre del equipo en todas. Un partido de 61 goles daba ~70
 * tarjetas apiladas: había que leer el nombre del equipo en cada fila para
 * saber de quién era la jugada. Con el lado y el color haciendo ese trabajo,
 * cada evento baja a una línea y se ve de un vistazo cómo se fue el partido.
 */
function TimelineDetalle({ detalle }: { detalle: PartidoDetalle }) {
  const eventos = detalle.timeline;
  const minutosExcl = minutosExclusion(detalle.contexto.fase);
  if (eventos.length === 0) {
    return (
      <Card className="p-4">
        <p className="text-sm text-navy/60">Sin eventos registrados.</p>
      </Card>
    );
  }

  const ht = detalle.score_por_tiempo?.primer_tiempo;
  // Índice del primer evento del segundo tiempo (para el separador).
  const idxSegundo = eventos.findIndex((e) => e.tiempo === "SEGUNDO_TIEMPO");

  const fila = (e: TimelineItem) => {
    const esLocal = e.equipo_lado === "local";
    const detalleEvento = (
      <div
        className={`flex min-w-0 items-center gap-2 ${
          esLocal ? "justify-end text-right" : "justify-start text-left"
        }`}
      >
        {esLocal && (
          <span translate={e.jugador_nombre ? "no" : undefined} className="line-clamp-2 min-w-0 break-words text-sm leading-tight text-navy">
            {e.jugador_nombre ?? TIPO_EVENTO_LABEL[e.tipo]}
          </span>
        )}
        <span className="shrink-0" title={TIPO_EVENTO_LABEL[e.tipo]}>
          <MarcaEvento tipo={e.tipo} />
        </span>
        {!esLocal && (
          <span translate={e.jugador_nombre ? "no" : undefined} className="line-clamp-2 min-w-0 break-words text-sm leading-tight text-navy">
            {e.jugador_nombre ?? TIPO_EVENTO_LABEL[e.tipo]}
          </span>
        )}
      </div>
    );

    return (
      <li
        key={e.id}
        className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 py-1.5"
      >
        {/* El lector de pantalla no ve columnas: se le dice el lado y el tipo. */}
        <span className="sr-only">
          {esLocal ? detalle.equipos.local.nombre : detalle.equipos.visitante.nombre}
          {": "}
          {TIPO_EVENTO_LABEL[e.tipo]}
          {e.jugador_nombre ? ` de ${e.jugador_nombre}` : ""}
          {` al minuto ${e.minuto}`}
        </span>

        <div aria-hidden="true">{esLocal ? detalleEvento : null}</div>

        <span
          className="flex h-8 w-12 shrink-0 items-center justify-center rounded-full border-2 bg-white font-display text-sm text-navy"
          style={{ borderColor: e.color }}
          aria-hidden="true"
        >
          {e.minuto}'
        </span>

        <div aria-hidden="true">{!esLocal ? detalleEvento : null}</div>
      </li>
    );
  };

  /** Los minutos que deja la roja al equipo (1 en grupos, 2 en la fase final), del mismo lado que la roja. */
  const filaDosMinutos = (e: TimelineItem) => {
    const esLocal = e.equipo_lado === "local";
    const texto = (
      <div
        className={`flex min-w-0 items-center gap-2 ${
          esLocal ? "justify-end text-right" : "justify-start text-left"
        }`}
      >
        {esLocal && <span className="text-xs italic text-navy/70">{minutosParaEquipo(minutosExcl)}</span>}
        <MarcaEvento tipo="EXCLUSION_2MIN" />
        {!esLocal && <span className="text-xs italic text-navy/70">{minutosParaEquipo(minutosExcl)}</span>}
      </div>
    );
    return (
      <li className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 py-1">
        <span className="sr-only">
          {esLocal ? detalle.equipos.local.nombre : detalle.equipos.visitante.nombre}
          {`: ${minutosExcl === 1 ? "1 minuto" : `${minutosExcl} minutos`} con uno menos por la descalificación, al minuto ${e.minuto}`}
        </span>
        <div aria-hidden="true">{esLocal ? texto : null}</div>
        <span className="w-12" aria-hidden="true" />
        <div aria-hidden="true">{!esLocal ? texto : null}</div>
      </li>
    );
  };

  return (
    <Card className="p-3 sm:p-4">
      {/* Encabezado de columnas: sin esto, con pocos eventos no se entiende
          qué lado es cada uno. */}
      <div className="mb-2 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-b border-navy/10 pb-2 text-xs font-semibold uppercase tracking-wide text-navy/50">
        <span translate="no" className="truncate text-right">{detalle.equipos.local.nombre}</span>
        <span className="w-12" />
        <span translate="no" className="truncate text-left">{detalle.equipos.visitante.nombre}</span>
      </div>

      <ul>
        {eventos.map((e, i) => (
          <Fragment key={e.id}>
            {i === idxSegundo && idxSegundo > 0 && ht && (
              <li className="my-2 flex items-center gap-3 text-center text-xs font-semibold uppercase tracking-widest text-navy/40">
                <span className="h-px flex-1 bg-navy/15" />
                Medio tiempo · {ht.local} : {ht.visitante}
                <span className="h-px flex-1 bg-navy/15" />
              </li>
            )}
            {fila(e)}
            {rojaConDosMinutos(e, eventos) && filaDosMinutos(e)}
          </Fragment>
        ))}
      </ul>
    </Card>
  );
}

function PlantelesPreview({
  local,
  visitante,
  nombreLocal,
  nombreVisitante,
  mensaje,
}: {
  local: PlantelItem[];
  visitante: PlantelItem[];
  nombreLocal: string;
  nombreVisitante: string;
  mensaje: string;
}) {
  const columna = (nombre: string, plantel: PlantelItem[]) => (
    <Card className="overflow-hidden">
      <p translate="no" className="truncate bg-cream/60 px-3 py-2 text-xs font-semibold uppercase text-navy/60">
        {nombre}
      </p>
      {plantel.length === 0 ? (
        <p className="px-3 py-3 text-sm text-navy/50">Sin plantel cargado.</p>
      ) : (
        <ul className="divide-y divide-navy/5">
          {plantel.map((j) => (
            <li key={j.id} className="flex items-center gap-2 px-3 py-2">
              <span className="flex h-6 w-7 shrink-0 items-center justify-center rounded bg-gold/20 font-display text-xs text-gold-dark">
                {camiseta(j.numero_camiseta)}
              </span>
              <span translate="no" className="truncate text-sm text-navy">{j.nombre}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );

  return (
    <div className="space-y-3">
      <Card className="bg-navy/5 p-3 text-center text-sm text-navy/60">{mensaje}</Card>
      <h2 className="heading text-2xl text-navy">Planteles</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {columna(nombreLocal, local)}
        {columna(nombreVisitante, visitante)}
      </div>
    </div>
  );
}
