import { Link, useParams } from "react-router-dom";
import { partidosApi } from "../../api/partidosApi";
import { jugadoresApi } from "../../api/jugadoresApi";
import type { Jugador } from "../../api/types";
import { CATEGORIA_LABEL, TIPO_EVENTO_LABEL } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { formatFecha } from "../../lib/format";
import { Card } from "../../components/ui/Card";
import { Badge, EstadoBadge } from "../../components/ui/Badge";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";
import { TeamCrest } from "../../components/handball/TeamCrest";
import { EventTimeline } from "../../components/handball/EventTimeline";

export function PartidoDetallePage() {
  const { id } = useParams();
  const partidoId = Number(id);

  const { data, loading, error, reload } = useAsync(async () => {
    const detalle = await partidosApi.detalle(partidoId);
    let jugadores: Jugador[] = [];
    if (detalle.disponible) {
      const [local, visitante] = await Promise.all([
        jugadoresApi.list({ equipo_id: detalle.partido.equipo_local_id }),
        jugadoresApi.list({ equipo_id: detalle.partido.equipo_visitante_id }),
      ]);
      jugadores = [...local, ...visitante];
    }
    return { detalle, jugadores };
  }, [partidoId]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;

  const { detalle, jugadores } = data;
  const p = detalle.partido;
  const equipos = [p.equipo_local, p.equipo_visitante].filter(
    (e): e is NonNullable<typeof e> => Boolean(e),
  );

  const back = (
    <Link to="/fixture" className="text-sm font-semibold text-gold-dark hover:underline">
      ← Volver al fixture
    </Link>
  );

  return (
    <div className="space-y-5">
      {back}

      {/* 1. Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold uppercase tracking-wide text-navy/60">
          {CATEGORIA_LABEL[p.categoria]}
          {p.fase ? ` · ${p.fase}` : ""}
        </span>
        <EstadoBadge estado={p.estado} />
      </div>

      {/* 2. Marcador */}
      <Card className="p-6">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="flex flex-col items-center gap-2 text-center">
            <TeamCrest
              nombre={p.equipo_local?.nombre ?? "Local"}
              logoUrl={p.equipo_local?.logo_url}
              size="lg"
            />
            <span className="text-sm font-semibold text-navy">
              {p.equipo_local?.nombre ?? "Local"}
            </span>
          </div>
          <div className="text-center">
            {p.marcador_visible ? (
              <span className="heading text-5xl text-navy">
                {p.goles_local}
                <span className="mx-2 text-navy/30">:</span>
                {p.goles_visitante}
              </span>
            ) : (
              <span className="heading text-2xl text-navy/40">
                {p.estado === "EN_CURSO" ? "En vivo" : "VS"}
              </span>
            )}
            <p className="mt-2 text-xs text-navy/60">
              {formatFecha(p.fecha)} · {p.hora}
            </p>
            {p.cancha && <p className="text-xs text-navy/50">{p.cancha}</p>}
          </div>
          <div className="flex flex-col items-center gap-2 text-center">
            <TeamCrest
              nombre={p.equipo_visitante?.nombre ?? "Visitante"}
              logoUrl={p.equipo_visitante?.logo_url}
              size="lg"
            />
            <span className="text-sm font-semibold text-navy">
              {p.equipo_visitante?.nombre ?? "Visitante"}
            </span>
          </div>
        </div>
      </Card>

      {!detalle.disponible ? (
        <EmptyState
          title="Detalle no disponible aún"
          message="El detalle completo se publica cuando el partido finaliza."
        />
      ) : (
        <>
          {/* 3. Goleadores */}
          <section>
            <h2 className="heading mb-2 text-2xl text-navy">Goleadores</h2>
            <Card className="p-4">
              {detalle.goleadores.length === 0 ? (
                <p className="text-sm text-navy/60">Sin goles en este partido.</p>
              ) : (
                <ul className="divide-y divide-navy/5">
                  {detalle.goleadores.map((g) => (
                    <li
                      key={g.jugador_id}
                      className="flex items-center justify-between py-2"
                    >
                      <span className="text-sm font-medium text-navy">
                        {g.nombre_jugador}
                      </span>
                      <span className="heading text-lg text-gold-dark">
                        {g.goles}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </section>

          {/* 4. Timeline */}
          <section>
            <h2 className="heading mb-2 text-2xl text-navy">Timeline</h2>
            <EventTimeline
              eventos={detalle.eventos}
              jugadores={jugadores}
              equipos={equipos}
            />
          </section>

          {/* 5. Sanciones */}
          <section>
            <h2 className="heading mb-2 text-2xl text-navy">Sanciones</h2>
            <Card className="p-4">
              {detalle.sanciones.length === 0 ? (
                <p className="text-sm text-navy/60">Sin sanciones registradas.</p>
              ) : (
                <ul className="space-y-2">
                  {detalle.sanciones.map((s) => (
                    <li
                      key={s.id}
                      className="flex items-center gap-3 text-sm text-navy"
                    >
                      <span className="flex h-7 w-9 items-center justify-center rounded bg-navy font-display text-xs text-cream">
                        {s.minuto}'
                      </span>
                      <span aria-hidden="true">
                        {s.tipo === "TARJETA_ROJA" ? "🟥" : "🟨"}
                      </span>
                      <span className="font-medium">
                        {s.nombre_jugador ?? "—"}
                      </span>
                      <span className="text-navy/50">
                        {TIPO_EVENTO_LABEL[s.tipo]}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </section>

          {/* 6 y 7. Árbitros, planillero y observaciones */}
          <section className="grid gap-4 sm:grid-cols-2">
            <Card className="p-4">
              <h2 className="heading mb-2 text-xl text-navy">Árbitros</h2>
              {p.arbitros.length === 0 ? (
                <p className="text-sm text-navy/60">No registrados.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {p.arbitros.map((a) => (
                    <Badge key={a.id} tone="neutral">
                      {a.nombre}
                    </Badge>
                  ))}
                </div>
              )}
            </Card>
            <Card className="p-4">
              <h2 className="heading mb-2 text-xl text-navy">Acta</h2>
              <p className="text-sm text-navy">
                <span className="text-navy/50">Planillero: </span>
                {p.planillero_nombre ?? "—"}
              </p>
              {p.observaciones && (
                <p className="mt-1 text-sm text-navy">
                  <span className="text-navy/50">Observaciones: </span>
                  {p.observaciones}
                </p>
              )}
            </Card>
          </section>
        </>
      )}
    </div>
  );
}
