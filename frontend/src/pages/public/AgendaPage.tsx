import { partidosApi } from "../../api/partidosApi";
import type { Partido } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { formatFechaLarga } from "../../lib/format";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";
import { MatchCard } from "../../components/handball/MatchCard";

function agruparPorFecha(partidos: Partido[]): [string, Partido[]][] {
  const grupos = new Map<string, Partido[]>();
  for (const p of partidos) {
    const lista = grupos.get(p.fecha) ?? [];
    lista.push(p);
    grupos.set(p.fecha, lista);
  }
  return [...grupos.entries()].sort(([a], [b]) => a.localeCompare(b));
}

export function AgendaPage() {
  const { data, loading, error, reload } = useAsync(
    () => partidosApi.list(),
    [],
  );

  return (
    <div className="space-y-5">
      <SectionTitle>Agenda del torneo</SectionTitle>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="Sin cronograma" message="Aún no hay partidos agendados." />
      ) : (
        <div className="space-y-8">
          {agruparPorFecha(data).map(([fecha, partidos]) => (
            <section key={fecha}>
              <h3 className="heading mb-3 border-b border-navy/10 pb-1 text-xl text-navy">
                {formatFechaLarga(fecha)}
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                {partidos
                  .sort((a, b) => a.hora.localeCompare(b.hora))
                  .map((p) => (
                    <MatchCard key={p.id} partido={p} />
                  ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
