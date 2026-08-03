import { Link } from "react-router-dom";
import { partidosApi } from "../../api/partidosApi";
import { estadisticasApi } from "../../api/estadisticasApi";
import type { Goleador, Partido, PosicionFila } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { Card } from "../../components/ui/Card";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";
import { MatchCard } from "../../components/handball/MatchCard";
import { StandingsTable } from "../../components/handball/StandingsTable";
import { TopScorersTable } from "../../components/handball/TopScorersTable";

interface HomeData {
  enVivo: Partido[];
  proximos: Partido[];
  posiciones: PosicionFila[];
  goleadores: Goleador[];
}

const YT = import.meta.env.VITE_YOUTUBE_URL ?? "https://www.youtube.com";

export function HomePage() {
  const { data, loading, error, reload } = useAsync<HomeData>(async () => {
    const [enVivo, programados, posiciones, goleadores] = await Promise.all([
      partidosApi.list({ estado: "EN_CURSO" }),
      partidosApi.list({ estado: "PROGRAMADO" }),
      estadisticasApi.posiciones(),
      estadisticasApi.goleadores(undefined, 5),
    ]);
    return {
      enVivo,
      proximos: programados.slice(0, 4),
      posiciones: posiciones.slice(0, 5),
      goleadores,
    };
  }, []);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;

  return (
    <div className="space-y-10">
      <section className="overflow-hidden rounded-2xl bg-navy px-6 py-8 text-cream">
        <p className="text-sm font-semibold uppercase tracking-widest text-gold">
          Torneo universitario
        </p>
        <h1 className="heading mt-1 text-4xl leading-none sm:text-5xl">
          Medellín Handball Cup
        </h1>
        <p className="mt-2 max-w-lg text-sm text-cream/70">
          Sigue los resultados en vivo, el fixture, la tabla de posiciones y los
          goleadores del torneo.
        </p>
      </section>

      {data.enVivo.length > 0 && (
        <section>
          <SectionTitle>En vivo</SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2">
            {data.enVivo.map((p) => (
              <MatchCard key={p.id} partido={p} highlight />
            ))}
          </div>
        </section>
      )}

      <section>
        <SectionTitle
          action={
            <Link to="/fixture" className="text-sm font-semibold text-gold-dark">
              Ver fixture →
            </Link>
          }
        >
          Próximos partidos
        </SectionTitle>
        {data.proximos.length === 0 ? (
          <EmptyState title="Sin partidos programados" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {data.proximos.map((p) => (
              <MatchCard key={p.id} partido={p} />
            ))}
          </div>
        )}
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div>
          <SectionTitle
            action={
              <Link
                to="/estadisticas"
                className="text-sm font-semibold text-gold-dark"
              >
                Ver tabla →
              </Link>
            }
          >
            Posiciones
          </SectionTitle>
          <Card className="p-4">
            <StandingsTable filas={data.posiciones} />
          </Card>
        </div>

        <div>
          <SectionTitle
            action={
              <Link
                to="/estadisticas"
                className="text-sm font-semibold text-gold-dark"
              >
                Ver todos →
              </Link>
            }
          >
            Goleadores
          </SectionTitle>
          <Card className="p-4">
            <TopScorersTable goleadores={data.goleadores} />
          </Card>
        </div>
      </section>

      <section>
        <SectionTitle
          action={
            <Link
              to="/transmisiones"
              className="text-sm font-semibold text-gold-dark"
            >
              Ver más →
            </Link>
          }
        >
          Ediciones anteriores
        </SectionTitle>
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-sm text-navy/60">
            Revive los mejores momentos de ediciones pasadas en nuestro canal.
          </p>
          <a
            href={YT}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-gold px-5 py-2.5 text-sm font-semibold text-navy shadow-sm transition-all duration-150 hover:bg-gold-dark hover:shadow-md active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-cream"
          >
            Ir al canal de YouTube
          </a>
        </Card>
      </section>
    </div>
  );
}
