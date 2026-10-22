import { useMemo, useState } from "react";
import { partidosApi } from "../../api/partidosApi";
import { agendaApi } from "../../api/agendaApi";
import type { ActividadAgenda, Partido } from "../../api/types";
import { TIPO_ACTIVIDAD_LABEL } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { formatFechaLarga } from "../../lib/format";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { Card } from "../../components/ui/Card";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";
import { MatchCard } from "../../components/handball/MatchCard";

type Tab = "partidos" | "actividades" | "todo";

const ICONO_TIPO: Record<string, string> = {
  CEREMONIA: "🎉",
  REUNION_TECNICA: "📋",
  RECREATIVO: "🏃",
  PREMIACION: "🏆",
  OTRO: "📌",
};

interface ItemFecha {
  fecha: string;
  partidos: Partido[];
  actividades: ActividadAgenda[];
}

export function AgendaPage() {
  const [tab, setTab] = useState<Tab>("todo");

  const { data, loading, error, reload } = useAsync(async () => {
    const [partidos, actividades] = await Promise.all([
      partidosApi.list(),
      agendaApi.listActividades().catch(() => []),
    ]);
    return { partidos, actividades };
  }, []);

  const dias = useMemo<ItemFecha[]>(() => {
    if (!data) return [];
    const mapa = new Map<string, ItemFecha>();
    const ensure = (fecha: string) => {
      if (!mapa.has(fecha))
        mapa.set(fecha, { fecha, partidos: [], actividades: [] });
      return mapa.get(fecha)!;
    };
    if (tab !== "actividades") {
      for (const p of data.partidos) ensure(p.fecha).partidos.push(p);
    }
    if (tab !== "partidos") {
      for (const a of data.actividades) ensure(a.fecha).actividades.push(a);
    }
    return [...mapa.values()]
      .map((d) => ({
        ...d,
        partidos: d.partidos.sort((a, b) => a.hora.localeCompare(b.hora)),
        actividades: d.actividades.sort((a, b) =>
          a.hora_inicio.localeCompare(b.hora_inicio),
        ),
      }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
  }, [data, tab]);

  const vacio =
    dias.length === 0 ||
    dias.every((d) => d.partidos.length === 0 && d.actividades.length === 0);

  return (
    <div className="space-y-5">
      <SectionTitle>Agenda del torneo</SectionTitle>

      {/* Segmented control: Partidos / Actividades / Todo */}
      <div className="inline-flex rounded-xl bg-navy/5 p-1">
        {(
          [
            ["todo", "Todo"],
            ["partidos", "Partidos"],
            ["actividades", "Actividades"],
          ] as [Tab, string][]
        ).map(([t, label]) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            aria-pressed={tab === t}
            className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
              tab === t ? "bg-navy text-cream shadow-sm" : "text-navy/70 hover:text-navy"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : vacio ? (
        <EmptyState
          title="Sin cronograma"
          message={
            tab === "actividades"
              ? "Aún no hay actividades programadas."
              : "Aún no hay elementos agendados."
          }
        />
      ) : (
        <div className="space-y-8">
          {dias.map((dia) => {
            if (dia.partidos.length === 0 && dia.actividades.length === 0)
              return null;
            return (
              <section key={dia.fecha}>
                <h3 className="heading mb-3 border-b border-navy/10 pb-1 text-xl capitalize text-navy">
                  {formatFechaLarga(dia.fecha)}
                </h3>

                {dia.actividades.length > 0 && (
                  <div className="mb-4 space-y-2">
                    {dia.actividades.map((a) => (
                      <ActividadRow key={a.id} actividad={a} />
                    ))}
                  </div>
                )}

                {dia.partidos.length > 0 && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {dia.partidos.map((p) => (
                      <MatchCard key={p.id} partido={p} clickable desde="/agenda" />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ActividadRow({ actividad }: { actividad: ActividadAgenda }) {
  return (
    <Card className="flex items-start gap-3 border-l-4 border-gold p-3">
      <div className="flex flex-col items-center">
        <span className="heading text-lg leading-none text-navy">
          {actividad.hora_inicio}
        </span>
        {actividad.hora_fin && (
          <span className="text-[10px] text-navy/50">{actividad.hora_fin}</span>
        )}
      </div>
      <span className="text-xl" aria-hidden="true">
        {ICONO_TIPO[actividad.tipo] ?? "📌"}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold text-navy">{actividad.titulo}</p>
          <span className="rounded-full bg-navy/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-navy/60">
            {TIPO_ACTIVIDAD_LABEL[actividad.tipo]}
          </span>
        </div>
        {actividad.descripcion && (
          <p className="mt-0.5 text-sm text-navy/60">{actividad.descripcion}</p>
        )}
        {actividad.ubicacion && (
          <p className="mt-0.5 text-xs text-navy/50">📍 {actividad.ubicacion}</p>
        )}
      </div>
    </Card>
  );
}
