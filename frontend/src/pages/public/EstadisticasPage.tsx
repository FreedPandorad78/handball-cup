import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { estadisticasApi } from "../../api/estadisticasApi";
import { equiposApi } from "../../api/equiposApi";
import type { Categoria, Equipo, PosicionFila } from "../../api/types";
import { CATEGORIAS, CATEGORIA_LABEL } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { FilterPills } from "../../components/ui/FilterPills";
import { Card } from "../../components/ui/Card";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";
import { StandingsTable } from "../../components/handball/StandingsTable";
import { useAutoRefresco } from "../../hooks/useAutoRefresco";

interface Data {
  posiciones: PosicionFila[];
  equipos: Equipo[];
}

// Etiqueta compacta por categoría para los chips de navegación.
const CATEGORIA_CORTA: Record<Categoria, string> = {
  CADETE_MASCULINO: "Cad. Masculino",
  CADETE_FEMENINO: "Cad. Femenino",
  INFANTIL_MASCULINO: "Inf. Masculino",
  INFANTIL_FEMENINO: "Inf. Femenino",
};

const anchorId = (c: Categoria) => `cat-${c}`;

export function EstadisticasPage() {
  const [categoria, setCategoria] = useState<Categoria | "">("");
  const [grupo, setGrupo] = useState<string>("");

  const { data, loading, error, reload, refrescar } = useAsync<Data>(
    async () => {
      const cat = categoria || undefined;
      const [posiciones, equipos] = await Promise.all([
        estadisticasApi.posiciones(cat),
        equiposApi.list(cat),
      ]);
      return { posiciones, equipos };
    },
    [categoria],
  );

  // Solo cambia cuando finaliza un partido; no hace falta insistir tan seguido.
  useAutoRefresco(refrescar, { intervalo: 60_000 });

  // Estructura Categoría -> Grupos. Se muestran TODAS las categorías del torneo
  // (incluidas las que aún no tienen equipos, p. ej. Infantil Femenino).
  const bloques = useMemo(() => {
    if (!data) return [];
    const porCat = new Map<Categoria, Set<string>>();
    for (const e of data.equipos) {
      if (!porCat.has(e.categoria)) porCat.set(e.categoria, new Set());
      porCat.get(e.categoria)!.add(e.grupo);
    }
    const cats = categoria ? [categoria] : CATEGORIAS;
    return cats.map((cat) => ({
      categoria: cat,
      grupos: Array.from(porCat.get(cat) ?? [])
        .filter((g) => !grupo || g === grupo)
        .sort(),
    }));
  }, [data, grupo, categoria]);

  // Sin ningún equipo inscrito en todo el torneo, cuatro bloques de
  // «Sin equipos inscritos» con «0 grupos · 0 equipos» se veían a sitio roto.
  const torneoSinEquipos = !categoria && data !== null && data.equipos.length === 0;

  const gruposDisponibles = useMemo(() => {
    const s = new Set((data?.equipos ?? []).map((e) => e.grupo));
    return Array.from(s).sort();
  }, [data]);

  const filasDe = (cat: Categoria, g: string) =>
    (data?.posiciones ?? [])
      .filter((f) => f.categoria === cat && f.grupo === g)
      .sort(
        (a, b) =>
          b.pts - a.pts ||
          b.dg - a.dg ||
          b.gf - a.gf ||
          a.nombre_equipo.localeCompare(b.nombre_equipo),
      );

  // Metadatos por categoría (grupos, equipos, partidos contabilizados).
  const metaDe = (cat: Categoria) => {
    const equipos = (data?.equipos ?? []).filter((e) => e.categoria === cat);
    const grupos = new Set(equipos.map((e) => e.grupo));
    const pj = (data?.posiciones ?? [])
      .filter((f) => f.categoria === cat)
      .reduce((s, f) => s + f.pj, 0);
    return { grupos: grupos.size, equipos: equipos.length, partidos: pj / 2 };
  };

  return (
    <div className="space-y-5">
      <SectionTitle>Estadísticas</SectionTitle>
      <p className="-mt-3 text-sm text-navy/60">
        Las posiciones cuentan solo los partidos de la fase de grupos.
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

      {/* Índice para saltar a cada bloque (scroll suave), solo con varias
          categorías. Va con etiqueta «Ir a» y una flecha ↓ en cada chip porque
          antes era indistinguible del filtro de arriba: dos filas de pastillas
          con los mismos nombres, una que filtra y otra que baja la página. */}
      {!categoria && bloques.length > 1 && !torneoSinEquipos && (
        <nav
          className="sin-barra -mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1"
          aria-label="Ir a categoría"
        >
          <span className="shrink-0 text-xs font-semibold uppercase text-navy/40">
            Ir a
          </span>
          {bloques.map((b) => (
            <a
              key={b.categoria}
              href={`#${anchorId(b.categoria)}`}
              className="flex shrink-0 items-center gap-1 rounded-lg border border-dashed border-navy/25 px-2.5 py-1 text-xs font-semibold text-navy/70 transition-colors hover:border-gold hover:text-gold-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
            >
              {CATEGORIA_CORTA[b.categoria]}
              <span aria-hidden="true">↓</span>
            </a>
          ))}
        </nav>
      )}

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? null : (
        <div>
          {/* Posiciones por categoría (cada una como bloque independiente) */}
          {torneoSinEquipos ? (
            <EmptyState
              title="Pronto, las posiciones"
              message="Las tablas aparecen apenas se inscriban los equipos del torneo."
            />
          ) : bloques.length === 0 ? (
            <EmptyState title="Sin equipos" />
          ) : (
            bloques.map((b, idx) => {
              const meta = metaDe(b.categoria);
              return (
                <section
                  key={b.categoria}
                  id={anchorId(b.categoria)}
                  className={`scroll-mt-24 ${idx > 0 ? "mt-14 border-t border-navy/10 pt-10" : "mt-2"}`}
                >
                  {/* Header de categoría (sticky para orientación al scrollear) */}
                  <div className="sticky top-16 z-20 -mx-4 mb-4 bg-cream/95 px-4 py-2 backdrop-blur">
                    {/* En el celular: título en una línea y datos debajo, para
                        que el encabezado fijo no se coma media pantalla. */}
                    <div className="flex flex-col gap-1 border-b-2 border-gold pb-2 sm:flex-row sm:items-end sm:justify-between sm:gap-3">
                      <h2 className="heading text-2xl leading-none text-navy sm:text-4xl">
                        {CATEGORIA_LABEL[b.categoria]}
                      </h2>
                      <p className="text-[11px] font-medium uppercase tracking-wide text-navy/50 sm:pb-0.5 sm:text-xs">
                        {meta.grupos} {meta.grupos === 1 ? "grupo" : "grupos"} ·{" "}
                        {meta.equipos} equipos · {meta.partidos}{" "}
                        {meta.partidos === 1 ? "partido" : "partidos"}
                      </p>
                    </div>
                  </div>

                  {/* Grupos de la categoría (o estado vacío si no hay equipos) */}
                  <div className="space-y-4">
                    {b.grupos.length === 0 && (
                      <Card className="p-4">
                        <EmptyState
                          title="Sin equipos inscritos"
                          message="Esta categoría todavía no tiene equipos inscritos."
                        />
                      </Card>
                    )}
                    {b.grupos.map((g) => {
                      const filas = filasDe(b.categoria, g);
                      // El backend devuelve una fila por equipo inscrito, con
                      // ceros si aún no jugó. Que no haya filas significa que no
                      // hay equipos en el grupo, no que falten resultados.
                      const sinJugar = filas.every((f) => f.pj === 0);
                      return (
                        <div key={g}>
                          <div className="mb-1.5 inline-flex items-center gap-2 rounded-full bg-navy px-3 py-1 text-xs font-semibold uppercase tracking-wide text-cream">
                            Grupo {g}
                          </div>
                          <Card className="p-3 sm:p-4">
                            {filas.length === 0 ? (
                              <EmptyState
                                title="Sin equipos inscritos"
                                message="Este grupo todavía no tiene equipos inscritos."
                              />
                            ) : (
                              <>
                                <StandingsTable filas={filas} />
                                {sinJugar && (
                                  <p className="mt-3 text-xs text-navy/60">
                                    Aún no se han jugado partidos en este grupo:
                                    todos los equipos figuran en cero.
                                  </p>
                                )}
                              </>
                            )}
                          </Card>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}

          {/* Los goleadores viven en su propia sección: /goleadores */}
          <section className="mt-14 border-t border-navy/10 pt-8">
            <Link
              to="/goleadores"
              className="flex items-center justify-between gap-3 rounded-lg border border-navy/10 bg-white px-4 py-3 transition-colors hover:border-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
            >
              <span>
                <span className="heading block text-xl text-navy">Goleadores</span>
                <span className="text-xs text-navy/60">
                  Tabla completa por categoría y grupo
                </span>
              </span>
              <svg
                className="h-5 w-5 shrink-0 text-gold-dark"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </Link>
          </section>
        </div>
      )}
    </div>
  );
}
