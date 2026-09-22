import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { estadisticasApi } from "../../api/estadisticasApi";
import { equiposApi } from "../../api/equiposApi";
import type { Categoria, Equipo, Goleador } from "../../api/types";
import { CATEGORIAS, CATEGORIA_LABEL } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { FilterPills } from "../../components/ui/FilterPills";
import { Card } from "../../components/ui/Card";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";
import { TopScorersTable } from "../../components/handball/TopScorersTable";
import { useAutoRefresco } from "../../hooks/useAutoRefresco";

interface Data {
  goleadores: Goleador[];
  equipos: Equipo[];
}

const LIMITE = 50;

export function GoleadoresPage() {
  const [categoria, setCategoria] = useState<Categoria | "">("");
  const [grupo, setGrupo] = useState<string>("");

  const { data, loading, error, reload, refrescar } = useAsync<Data>(
    async () => {
      const cat = categoria || undefined;
      const [goleadores, equipos] = await Promise.all([
        estadisticasApi.goleadores(cat, LIMITE, grupo || undefined),
        equiposApi.list(cat),
      ]);
      return { goleadores, equipos };
    },
    [categoria, grupo],
  );

  // Solo cambia cuando finaliza un partido; no hace falta insistir tan seguido.
  useAutoRefresco(refrescar, { intervalo: 60_000 });

  const gruposDisponibles = useMemo(() => {
    const s = new Set((data?.equipos ?? []).map((e) => e.grupo));
    return Array.from(s).sort();
  }, [data]);

  // Con una categoría elegida se muestra una tabla única; sin ella, un bloque
  // por categoría para no mezclar goleadores de torneos distintos.
  const bloques = useMemo(() => {
    if (!data) return [];
    if (categoria) return [{ categoria, goleadores: data.goleadores }];
    return CATEGORIAS.map((c) => ({
      categoria: c,
      goleadores: data.goleadores.filter((g) => g.categoria === c),
    })).filter((b) => b.goleadores.length > 0);
  }, [data, categoria]);

  // Suma de los goles de la tabla que se está mostrando, que está acotada a
  // LIMITE. NO es el total del torneo: decía «Goles 945» cuando el torneo
  // llevaba 4.695, porque solo contaba a los 50 primeros.
  const golesEnTabla = useMemo(
    () => (data?.goleadores ?? []).reduce((s, g) => s + g.goles, 0),
    [data],
  );

  return (
    <div className="space-y-5">
      <SectionTitle>Goleadores</SectionTitle>

      <p className="-mt-2 text-sm text-navy/60">
        Solo se contabilizan los goles de partidos finalizados.
      </p>

      <div className="space-y-3">
        <FilterPills<Categoria>
          label="Categoría"
          value={categoria}
          onChange={(v) => {
            setCategoria(v);
            setGrupo("");
          }}
          options={[
            { value: "", label: "Todas" },
            ...CATEGORIAS.map((c) => ({ value: c, label: CATEGORIA_LABEL[c] })),
          ]}
        />
        {gruposDisponibles.length > 1 && (
          <FilterPills
            label="Grupo"
            value={grupo}
            onChange={setGrupo}
            options={[
              { value: "", label: "Todos" },
              ...gruposDisponibles.map((g) => ({ value: g, label: `Grupo ${g}` })),
            ]}
          />
        )}
      </div>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? null : bloques.length === 0 ? (
        <Card className="p-4">
          <EmptyState
            title="Todavía no hay goles"
            message="Esta tabla se arma con los partidos ya finalizados. Mientras tanto, mirá cuándo juega tu equipo."
            action={
              <Link
                to="/fixture"
                className="inline-flex min-h-[40px] items-center rounded-xl bg-gold px-4 text-sm font-semibold text-navy transition-colors hover:bg-gold-dark"
              >
                Ver el fixture
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="space-y-8">
          {/* Resumen */}
          <div className="flex flex-wrap gap-3">
            <div className="rounded-lg border border-navy/10 bg-white px-4 py-2">
              <p className="text-[11px] font-medium uppercase tracking-wide text-navy/50">
                Goleadores
              </p>
              <p className="heading text-2xl text-navy">{data.goleadores.length}</p>
            </div>
            <div className="rounded-lg border border-navy/10 bg-white px-4 py-2">
              <p className="text-[11px] font-medium uppercase tracking-wide text-navy/50">
                Sus goles
              </p>
              <p className="heading text-2xl text-gold-dark">{golesEnTabla}</p>
            </div>
          </div>

          {bloques.map((b) => (
            <section key={b.categoria}>
              {!categoria && (
                <div className="mb-3 flex items-end justify-between gap-3 border-b-2 border-gold pb-2">
                  <h2 className="heading text-2xl leading-none text-navy sm:text-3xl">
                    {CATEGORIA_LABEL[b.categoria]}
                  </h2>
                  <p className="pb-0.5 text-[11px] font-medium uppercase tracking-wide text-navy/50">
                    {b.goleadores.length}{" "}
                    {b.goleadores.length === 1 ? "goleador" : "goleadores"}
                  </p>
                </div>
              )}
              <Card className="p-3 sm:p-4">
                <TopScorersTable goleadores={b.goleadores} />
              </Card>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
