import { useState } from "react";
import { partidosApi } from "../../api/partidosApi";
import type { Categoria, EstadoPartido } from "../../api/types";
import { CATEGORIAS, CATEGORIA_LABEL, ESTADOS, ESTADO_LABEL } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { FilterPills } from "../../components/ui/FilterPills";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";
import { MatchCard } from "../../components/handball/MatchCard";

export function FixturePage() {
  const [categoria, setCategoria] = useState<Categoria | "">("");
  const [estado, setEstado] = useState<EstadoPartido | "">("");

  const { data, loading, error, reload } = useAsync(
    () =>
      partidosApi.list({
        categoria: categoria || undefined,
        estado: estado || undefined,
      }),
    [categoria, estado],
  );

  return (
    <div className="space-y-5">
      <SectionTitle>Fixture</SectionTitle>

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
        <FilterPills<EstadoPartido>
          label="Estado"
          value={estado}
          onChange={setEstado}
          options={[
            { value: "", label: "Todos" },
            ...ESTADOS.map((e) => ({ value: e, label: ESTADO_LABEL[e] })),
          ]}
        />
      </div>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          title="Sin partidos"
          message="No hay partidos que coincidan con los filtros."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {data.map((p) => (
            <MatchCard key={p.id} partido={p} highlight={p.estado === "EN_CURSO"} />
          ))}
        </div>
      )}
    </div>
  );
}
