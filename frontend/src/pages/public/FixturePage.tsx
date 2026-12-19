import { etiquetaGrupo, GRUPO_FASE_FINAL } from "../../lib/fases";
import { LlaveFinal } from "../../components/handball/LlaveFinal";
import { useMemo, useState } from "react";
import { partidosApi } from "../../api/partidosApi";
import type { Categoria, EstadoPartido, Partido } from "../../api/types";
import { CATEGORIAS, CATEGORIA_LABEL, ESTADOS, ESTADO_LABEL } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { formatFechaLarga, hoyLocal } from "../../lib/format";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { FilterPills } from "../../components/ui/FilterPills";
import { Input } from "../../components/ui/Input";
import { Button } from "../../components/ui/Button";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";
import { MatchCard } from "../../components/handball/MatchCard";
import { useAutoRefresco } from "../../hooks/useAutoRefresco";

/** Los grupos en orden y la fase final al final. */
function ordenGrupos(a: string, b: string): number {
  if (a === GRUPO_FASE_FINAL) return 1;
  if (b === GRUPO_FASE_FINAL) return -1;
  return a.localeCompare(b);
}

export function FixturePage() {
  const [categoria, setCategoria] = useState<Categoria | "">("");
  const [grupo, setGrupo] = useState<string>("");
  const [estado, setEstado] = useState<EstadoPartido | "">("");
  const [fecha, setFecha] = useState<string>("");

  // Se filtra por categoría/estado/fecha en el backend; el grupo se aplica en
  // cliente para poder derivar las opciones de grupo disponibles.
  const { data, loading, error, reload, refrescar } = useAsync(
    () =>
      partidosApi.list({
        categoria: categoria || undefined,
        estado: estado || undefined,
        fecha: fecha || undefined,
      }),
    [categoria, estado, fecha],
  );

  useAutoRefresco(refrescar);

  const gruposDisponibles = useMemo(() => {
    const set = new Set((data ?? []).map((p) => p.grupo).filter(Boolean));
    return Array.from(set).sort(ordenGrupos);
  }, [data]);

  const partidos = useMemo(
    () => (grupo ? (data ?? []).filter((p) => p.grupo === grupo) : data ?? []),
    [data, grupo],
  );

  const secciones = useMemo(() => agrupar(partidos), [partidos]);

  // Los que se están jugando, de todas las categorías, arriba de todo. El
  // fixture va por categoría y con dos partidos a la vez (uno por coliseo) el
  // segundo quedaba muy abajo, después de toda la otra categoría: parecía que
  // no estaba. Con el filtro «En vivo» ya salen solos, no se repiten.
  const enVivo = useMemo(
    () =>
      estado
        ? []
        : partidos
            .filter((p) => p.estado === "EN_CURSO")
            .sort((a, b) => a.hora.localeCompare(b.hora) || (a.cancha ?? "").localeCompare(b.cancha ?? "")),
    [partidos, estado],
  );

  // Lo primero que se ve: los partidos que faltan del próximo día de juego
  // (hoy, si todavía quedan), de todas las categorías y por hora. Si no, había
  // que bajar por cada categoría desde el primer día para encontrarlos. Con
  // filtro de estado o de fecha la lista ya es esa, no se repite.
  const proximos = useMemo(() => {
    if (estado || fecha) return null;
    const hoy = hoyLocal();
    const pendientes = partidos.filter((p) => p.estado === "PROGRAMADO" && p.fecha >= hoy);
    if (pendientes.length === 0) return null;
    const dia = pendientes.reduce((min, p) => (p.fecha < min ? p.fecha : min), pendientes[0].fecha);
    return {
      fecha: dia,
      partidos: pendientes
        .filter((p) => p.fecha === dia)
        .sort((a, b) => a.hora.localeCompare(b.hora) || (a.cancha ?? "").localeCompare(b.cancha ?? "")),
    };
  }, [partidos, estado, fecha]);

  const hayFiltros = categoria || grupo || estado || fecha;
  const limpiar = () => {
    setCategoria("");
    setGrupo("");
    setEstado("");
    setFecha("");
  };

  return (
    <div className="space-y-5">
      <SectionTitle>Fixture</SectionTitle>

      {/* Barra de filtros */}
      <div className="space-y-3 rounded-xl bg-white p-4 shadow-card">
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
              ...gruposDisponibles.map((g) => ({ value: g, label: etiquetaGrupo(g) })),
            ]}
          />
        )}
        <FilterPills<EstadoPartido>
          label="Estado"
          value={estado}
          onChange={setEstado}
          options={[
            { value: "", label: "Todos" },
            ...ESTADOS.map((e) => ({ value: e, label: ESTADO_LABEL[e] })),
          ]}
        />
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-44">
            <Input
              label="Fecha"
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
            />
          </div>
          {hayFiltros && (
            <Button variant="ghost" size="sm" onClick={limpiar}>
              Limpiar filtros
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : secciones.length === 0 ? (
        hayFiltros ? (
          <EmptyState
            title="Sin partidos"
            message="No hay partidos que coincidan con los filtros."
            action={
              <Button variant="ghost" size="sm" onClick={limpiar}>
                Limpiar filtros
              </Button>
            }
          />
        ) : (
          <EmptyState
            title="Pronto, el fixture"
            message="Aquí vas a ver todos los partidos, con fecha, hora y cancha, apenas se programen."
          />
        )
      ) : (
        <div className="space-y-8">
          {enVivo.length > 0 && (
            <section aria-labelledby="en-vivo-ahora">
              <h2 id="en-vivo-ahora" className="heading flex items-center gap-2 text-2xl text-navy">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-600" aria-hidden="true" />
                En vivo ahora
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {enVivo.map((p) => (
                  <MatchCard key={p.id} partido={p} highlight clickable desde="/fixture" />
                ))}
              </div>
            </section>
          )}
          {proximos && (
            <section aria-labelledby="proximos-partidos">
              <h2 id="proximos-partidos" className="heading text-2xl text-navy">
                Próximos partidos
              </h2>
              <p className="mb-3 mt-1 border-b border-navy/10 pb-1 text-sm font-semibold text-navy/70">
                {formatFechaLarga(proximos.fecha)}
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {proximos.partidos.map((p) => (
                  <MatchCard key={p.id} partido={p} clickable desde="/fixture" />
                ))}
              </div>
            </section>
          )}
          {secciones.map((cat) => (
            <section key={cat.categoria}>
              <h2 className="heading text-2xl text-navy">
                {CATEGORIA_LABEL[cat.categoria]}
              </h2>
              <div className="mt-3 space-y-6">
                {cat.grupos.map((g) => (
                  <div key={g.grupo}>
                    <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-navy px-3 py-1 text-xs font-semibold uppercase tracking-wide text-cream">
                      {etiquetaGrupo(g.grupo)}
                    </div>
                    <div className="space-y-4">
                      {g.fechas.map((f) => (
                        <div key={f.fecha}>
                          {/* Sin `capitalize`: formatFechaLarga ya entrega
                              «Viernes 7 de agosto», y la clase lo convertía en
                              «Viernes 7 De Agosto». */}
                          <p className="mb-2 border-b border-navy/10 pb-1 text-sm font-semibold text-navy/70">
                            {formatFechaLarga(f.fecha)}
                          </p>
                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            {f.partidos.map((p) => (
                              <MatchCard
                                key={p.id}
                                partido={p}
                                highlight={p.estado === "EN_CURSO"}
                                clickable
                                desde="/fixture"
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                {/* La llave necesita todos los partidos de la fase final: con
                    filtro de estado, fecha u otro grupo quedaría a medias. */}
                {(!grupo || grupo === GRUPO_FASE_FINAL) && !estado && !fecha && (
                  <LlaveFinal categoria={cat.categoria} partidos={cat.partidos} />
                )}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

/* Agrupa: Categoría → Grupo → Fecha, respetando el orden oficial. */
interface GrupoFecha {
  fecha: string;
  partidos: Partido[];
}
interface GrupoBloque {
  grupo: string;
  fechas: GrupoFecha[];
}
interface CategoriaBloque {
  categoria: Categoria;
  grupos: GrupoBloque[];
  partidos: Partido[];
}

function agrupar(partidos: Partido[]): CategoriaBloque[] {
  const porCat = new Map<Categoria, Partido[]>();
  for (const p of partidos) {
    const arr = porCat.get(p.categoria) ?? [];
    arr.push(p);
    porCat.set(p.categoria, arr);
  }

  const ordenCat = CATEGORIAS.filter((c) => porCat.has(c));

  return ordenCat.map((categoria) => {
    const lista = porCat.get(categoria) ?? [];
    const porGrupo = new Map<string, Partido[]>();
    for (const p of lista) {
      const arr = porGrupo.get(p.grupo) ?? [];
      arr.push(p);
      porGrupo.set(p.grupo, arr);
    }
    const grupos: GrupoBloque[] = Array.from(porGrupo.keys())
      .sort(ordenGrupos)
      .map((grupo) => {
        const delGrupo = porGrupo.get(grupo) ?? [];
        const porFecha = new Map<string, Partido[]>();
        for (const p of delGrupo) {
          const arr = porFecha.get(p.fecha) ?? [];
          arr.push(p);
          porFecha.set(p.fecha, arr);
        }
        const fechas: GrupoFecha[] = Array.from(porFecha.keys())
          .sort()
          .map((fecha) => ({
            fecha,
            partidos: (porFecha.get(fecha) ?? []).sort((a, b) =>
              a.hora.localeCompare(b.hora),
            ),
          }));
        return { grupo, fechas };
      });
    return { categoria, grupos, partidos: lista };
  });
}
