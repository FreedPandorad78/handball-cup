import { useEffect, useState } from "react";
import { galeriaApi } from "../../api/galeriaApi";
import type { Categoria, GaleriaFoto } from "../../api/types";
import { CATEGORIAS, CATEGORIA_LABEL, categoriaLabel } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { FilterPills } from "../../components/ui/FilterPills";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";

export function GaleriaPage() {
  const [anio, setAnio] = useState<number | "">("");
  const [categoria, setCategoria] = useState<Categoria | "">("");
  const [lightbox, setLightbox] = useState<number | null>(null);

  const aniosReq = useAsync(() => galeriaApi.anios(), []);
  const fotosReq = useAsync(
    () =>
      galeriaApi.list({
        anio: anio || undefined,
        categoria: categoria || undefined,
      }),
    [anio, categoria],
  );

  const fotos = fotosReq.data ?? [];

  return (
    <div className="space-y-5">
      <SectionTitle>Galería histórica</SectionTitle>
      <p className="-mt-3 max-w-2xl text-sm text-navy/60">
        Revive las ediciones anteriores del torneo desde 2017.
      </p>

      <div className="space-y-3">
        {/* Sin años cargados, el filtro se reduce a un solo botón «Todos»:
            una pastilla que no filtra nada. Se oculta hasta que haya de dónde
            elegir. */}
        {(aniosReq.data ?? []).length > 0 && (
          <FilterPills
            label="Año"
            value={anio ? String(anio) : ""}
            onChange={(v) => setAnio(v ? Number(v) : "")}
            options={[
              { value: "", label: "Todos" },
              ...(aniosReq.data ?? []).map((a) => ({
                value: String(a),
                label: String(a),
              })),
            ]}
          />
        )}
        <FilterPills<Categoria>
          label="Categoría"
          value={categoria}
          onChange={setCategoria}
          options={[
            { value: "", label: "Todas" },
            ...CATEGORIAS.map((c) => ({ value: c, label: CATEGORIA_LABEL[c] })),
          ]}
        />
      </div>

      {fotosReq.loading ? (
        <LoadingState />
      ) : fotosReq.error ? (
        <ErrorState message={fotosReq.error} onRetry={fotosReq.reload} />
      ) : fotos.length === 0 ? (
        anio || categoria ? (
          <EmptyState
            title="Sin fotos"
            message="Aún no hay fotos para los filtros seleccionados."
          />
        ) : (
          <EmptyState
            title="Pronto, las fotos"
            message="Aquí van a estar las fotos de las ediciones del torneo."
          />
        )
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {fotos.map((foto, i) => (
            <button
              key={foto.id}
              onClick={() => setLightbox(i)}
              className="group relative aspect-square overflow-hidden rounded-xl bg-navy/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
              aria-label={`Ampliar: ${foto.titulo}`}
            >
              <img
                src={foto.image_url}
                alt={foto.titulo}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
              <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-navy/80 to-transparent px-2 py-2 text-left text-xs font-medium text-cream">
                {foto.anio} · {foto.titulo}
              </span>
            </button>
          ))}
        </div>
      )}

      {lightbox !== null && fotos[lightbox] && (
        <Lightbox
          fotos={fotos}
          index={lightbox}
          onClose={() => setLightbox(null)}
          onChange={setLightbox}
        />
      )}
    </div>
  );
}

function Lightbox({
  fotos,
  index,
  onClose,
  onChange,
}: {
  fotos: GaleriaFoto[];
  index: number;
  onClose: () => void;
  onChange: (i: number) => void;
}) {
  const foto = fotos[index];
  const prev = () => onChange((index - 1 + fotos.length) % fotos.length);
  const next = () => onChange((index + 1) % fotos.length);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, fotos.length]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-navy/90 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={foto.titulo}
      onClick={onClose}
    >
      <button
        onClick={onClose}
        aria-label="Cerrar"
        className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-cream hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
      >
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>

      <figure onClick={(e) => e.stopPropagation()} className="max-w-3xl">
        <img
          src={foto.image_url}
          alt={foto.titulo}
          className="max-h-[75vh] w-auto rounded-lg object-contain"
        />
        <figcaption className="mt-3 text-center text-cream">
          <p className="heading text-xl">{foto.titulo}</p>
          <p className="text-sm text-cream/70">
            {foto.anio}
            {foto.categoria ? ` · ${categoriaLabel(foto.categoria)}` : ""}
          </p>
          {foto.descripcion && (
            <p className="mt-1 text-sm text-cream/60">{foto.descripcion}</p>
          )}
        </figcaption>
      </figure>

      {fotos.length > 1 && (
        <>
          <button
            onClick={(e) => {
              e.stopPropagation();
              prev();
            }}
            aria-label="Anterior"
            className="absolute left-4 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-cream hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          >
            <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              next();
            }}
            aria-label="Siguiente"
            className="absolute right-4 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-cream hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          >
            <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 6l6 6-6 6" />
            </svg>
          </button>
        </>
      )}
    </div>
  );
}
