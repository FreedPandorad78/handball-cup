import { useMemo, useState } from "react";
import { equiposApi } from "../../api/equiposApi";
import { jugadoresApi } from "../../api/jugadoresApi";
import type { Categoria, Equipo } from "../../api/types";
import { CATEGORIAS, CATEGORIA_LABEL } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { camiseta, iniciales } from "../../lib/format";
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
  const [grupo, setGrupo] = useState<string>("");
  const [seleccionado, setSeleccionado] = useState<Equipo | null>(null);

  const { data, loading, error, reload } = useAsync(
    () => equiposApi.list(categoria || undefined),
    [categoria],
  );

  const gruposDisponibles = useMemo(() => {
    const s = new Set((data ?? []).map((e) => e.grupo));
    return Array.from(s).sort();
  }, [data]);

  // Estructura Categoría -> Grupo -> equipos, respetando el orden oficial.
  const bloques = useMemo(() => {
    const equipos = (data ?? []).filter((e) => !grupo || e.grupo === grupo);
    const porCat = new Map<Categoria, Map<string, Equipo[]>>();
    for (const e of equipos) {
      if (!porCat.has(e.categoria)) porCat.set(e.categoria, new Map());
      const g = porCat.get(e.categoria)!;
      if (!g.has(e.grupo)) g.set(e.grupo, []);
      g.get(e.grupo)!.push(e);
    }
    return CATEGORIAS.filter((c) => porCat.has(c)).map((cat) => ({
      categoria: cat,
      grupos: Array.from(porCat.get(cat)!.keys())
        .sort()
        .map((g) => ({ grupo: g, equipos: porCat.get(cat)!.get(g)! })),
    }));
  }, [data, grupo]);

  return (
    <div className="space-y-5">
      <SectionTitle>Equipos</SectionTitle>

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
      ) : bloques.length === 0 ? (
        <EmptyState title="Sin equipos" message="Aún no hay equipos registrados." />
      ) : (
        <div className="space-y-8">
          {bloques.map((b) => (
            <section key={b.categoria}>
              <h2 className="heading text-2xl text-navy">
                {CATEGORIA_LABEL[b.categoria]}
              </h2>
              <div className="mt-3 space-y-5">
                {b.grupos.map((g) => (
                  <div key={g.grupo}>
                    <div className="mb-2 inline-flex items-center rounded-full bg-navy px-3 py-1 text-xs font-semibold uppercase tracking-wide text-cream">
                      Grupo {g.grupo}
                      <span className="ml-2 text-cream/60">
                        {g.equipos.length}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
                      {g.equipos.map((equipo) => (
                        <TeamCard
                          key={equipo.id}
                          equipo={equipo}
                          onSelect={setSeleccionado}
                          // La lista ya viene agrupada por categoría y grupo:
                          // repetirlos en cada tarjeta era ruido.
                          mostrarContexto={false}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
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
        <TeamCrest
          nombre={equipo.nombre}
          logoUrl={equipo.logo_url}
          color={equipo.color}
          size="lg"
        />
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
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-gold/20 font-display text-sm text-gold-dark">
                {camiseta(j.numero_camiseta)}
              </span>
              {j.foto_url ? (
                <img
                  src={j.foto_url}
                  alt={j.nombre}
                  className="h-9 w-9 rounded-full border border-navy/10 object-cover"
                />
              ) : (
                <span translate="no" className="flex h-9 w-9 items-center justify-center rounded-full bg-navy/10 text-xs font-semibold text-navy">
                  {iniciales(j.nombre)}
                </span>
              )}
              <span translate="no" className="text-sm font-medium text-navy">{j.nombre}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
