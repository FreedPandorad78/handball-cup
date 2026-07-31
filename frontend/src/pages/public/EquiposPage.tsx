import { useState } from "react";
import { equiposApi } from "../../api/equiposApi";
import { jugadoresApi } from "../../api/jugadoresApi";
import type { Categoria, Equipo } from "../../api/types";
import { CATEGORIAS, CATEGORIA_LABEL } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { iniciales } from "../../lib/format";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { FilterPills } from "../../components/ui/FilterPills";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";
import { Modal } from "../../components/ui/Modal";
import { TeamCard } from "../../components/handball/TeamCard";
import { TeamCrest } from "../../components/handball/TeamCrest";

export function EquiposPage() {
  const [categoria, setCategoria] = useState<Categoria | "">("");
  const [seleccionado, setSeleccionado] = useState<Equipo | null>(null);

  const { data, loading, error, reload } = useAsync(
    () => equiposApi.list(categoria || undefined),
    [categoria],
  );

  return (
    <div className="space-y-5">
      <SectionTitle>Equipos</SectionTitle>

      <FilterPills<Categoria>
        label="Categoría"
        value={categoria}
        onChange={setCategoria}
        options={[
          { value: "", label: "Todas" },
          ...CATEGORIAS.map((c) => ({ value: c, label: CATEGORIA_LABEL[c] })),
        ]}
      />

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="Sin equipos" message="Aún no hay equipos registrados." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((equipo) => (
            <TeamCard
              key={equipo.id}
              equipo={equipo}
              onSelect={setSeleccionado}
            />
          ))}
        </div>
      )}

      <Modal
        open={Boolean(seleccionado)}
        title={seleccionado?.nombre ?? ""}
        onClose={() => setSeleccionado(null)}
      >
        {seleccionado && <RosterDetail equipo={seleccionado} />}
      </Modal>
    </div>
  );
}

function RosterDetail({ equipo }: { equipo: Equipo }) {
  const { data, loading, error, reload } = useAsync(
    () => jugadoresApi.list({ equipo_id: equipo.id }),
    [equipo.id],
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <TeamCrest nombre={equipo.nombre} logoUrl={equipo.logo_url} size="lg" />
        <div>
          <p className="text-sm text-navy/60">
            {CATEGORIA_LABEL[equipo.categoria]}
          </p>
          <p className="heading text-xl text-navy">Plantel</p>
        </div>
      </div>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="Sin jugadores" message="Este equipo no tiene plantel cargado." />
      ) : (
        <ul className="divide-y divide-navy/5">
          {data.map((j) => (
            <li key={j.id} className="flex items-center gap-3 py-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-gold/20 font-display text-sm text-gold-dark">
                {j.numero_camiseta}
              </span>
              {j.foto_url ? (
                <img
                  src={j.foto_url}
                  alt={j.nombre}
                  className="h-9 w-9 rounded-full border border-navy/10 object-cover"
                />
              ) : (
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-navy/10 text-xs font-semibold text-navy">
                  {iniciales(j.nombre)}
                </span>
              )}
              <span className="text-sm font-medium text-navy">{j.nombre}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
