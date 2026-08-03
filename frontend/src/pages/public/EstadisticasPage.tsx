import { useState } from "react";
import { estadisticasApi } from "../../api/estadisticasApi";
import type { Categoria } from "../../api/types";
import { CATEGORIAS, CATEGORIA_LABEL } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { FilterPills } from "../../components/ui/FilterPills";
import { Card } from "../../components/ui/Card";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { StandingsTable } from "../../components/handball/StandingsTable";
import { TopScorersTable } from "../../components/handball/TopScorersTable";

export function EstadisticasPage() {
  const [categoria, setCategoria] = useState<Categoria | "">("");
  const [grupo, setGrupo] = useState<string>("");

  const { data, loading, error, reload } = useAsync(
    async () => {
      const cat = categoria || undefined;
      const grp = grupo || undefined;
      const [posiciones, goleadores] = await Promise.all([
        estadisticasApi.posiciones(cat, grp),
        estadisticasApi.goleadores(cat, 20),
      ]);
      return { posiciones, goleadores };
    },
    [categoria, grupo],
  );

  return (
    <div className="space-y-5">
      <SectionTitle>Estadísticas</SectionTitle>

      <div className="space-y-3">
        <FilterPills<Categoria>
          label="Categoría"
          value={categoria}
          onChange={setCategoria}
          options={[
            { value: "", label: "Todas" },
            ...CATEGORIAS.map((c) => ({ value: c, label: CATEGORIA_LABEL[c] })),
          ]}
        />
        <FilterPills
          label="Grupo"
          value={grupo}
          onChange={setGrupo}
          options={[
            { value: "", label: "Todos" },
            { value: "A", label: "Grupo A" },
            { value: "B", label: "Grupo B" },
          ]}
        />
      </div>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? null : (
        <div className="grid gap-6 lg:grid-cols-2">
          <div>
            <h3 className="heading mb-3 text-xl text-navy">
              Tabla de posiciones
              {grupo ? ` · Grupo ${grupo}` : ""}
            </h3>
            <Card className="p-4">
              <StandingsTable filas={data.posiciones} />
            </Card>
          </div>
          <div>
            <h3 className="heading mb-3 text-xl text-navy">Goleadores</h3>
            <Card className="p-4">
              <TopScorersTable goleadores={data.goleadores} />
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
