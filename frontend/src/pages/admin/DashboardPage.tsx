import { Link } from "react-router-dom";
import { equiposApi } from "../../api/equiposApi";
import { jugadoresApi } from "../../api/jugadoresApi";
import { partidosApi } from "../../api/partidosApi";
import { useAsync } from "../../hooks/useAsync";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { Card } from "../../components/ui/Card";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { MatchCard } from "../../components/handball/MatchCard";

const ACCIONES = [
  { to: "/admin/equipos", label: "Gestionar equipos", desc: "Crear y editar equipos" },
  { to: "/admin/jugadores", label: "Gestionar jugadores", desc: "Plantel y camisetas" },
  { to: "/admin/partidos", label: "Gestionar partidos", desc: "Fixture y estados" },
  { to: "/admin/planilla", label: "Planilla en vivo", desc: "Registrar eventos" },
];

export function DashboardPage() {
  const { data, loading, error, reload } = useAsync(async () => {
    const [equipos, jugadores, partidos, enVivo] = await Promise.all([
      equiposApi.list(),
      jugadoresApi.list(),
      partidosApi.list(),
      partidosApi.list({ estado: "EN_CURSO" }),
    ]);
    return {
      totalEquipos: equipos.length,
      totalJugadores: jugadores.length,
      totalPartidos: partidos.length,
      enVivo,
    };
  }, []);

  return (
    <div className="space-y-6">
      <SectionTitle>Dashboard</SectionTitle>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : data ? (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Equipos" value={data.totalEquipos} />
            <Stat label="Jugadores" value={data.totalJugadores} />
            <Stat label="Partidos" value={data.totalPartidos} />
          </div>

          {data.enVivo.length > 0 && (
            <section>
              <h3 className="heading mb-3 text-xl text-navy">Partidos en vivo</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {data.enVivo.map((p) => (
                  <MatchCard
                    key={p.id}
                    partido={p}
                    highlight
                    desde="/admin/dashboard"
                  />
                ))}
              </div>
            </section>
          )}
        </>
      ) : null}

      <section>
        <h3 className="heading mb-3 text-xl text-navy">Acciones rápidas</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {ACCIONES.map((a) => (
            <Link
              key={a.to}
              to={a.to}
              className="rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
            >
              <Card className="flex items-center justify-between gap-3 p-5 transition-transform hover:-translate-y-0.5">
                <div>
                  <p className="text-lg font-semibold text-navy">{a.label}</p>
                  <p className="text-sm text-navy/60">{a.desc}</p>
                </div>
                <span className="heading text-2xl text-gold-dark" aria-hidden="true">
                  →
                </span>
              </Card>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card className="p-4 text-center">
      <p className="heading text-4xl text-gold-dark">{value}</p>
      <p className="text-xs uppercase tracking-wide text-navy/60">{label}</p>
    </Card>
  );
}
