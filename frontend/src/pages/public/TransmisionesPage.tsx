import { SectionTitle } from "../../components/ui/SectionTitle";
import { Card } from "../../components/ui/Card";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";
import { transmisionesApi } from "../../api/transmisionesApi";
import type { Transmision } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { useAutoRefresco } from "../../hooks/useAutoRefresco";
import { urlEmbed } from "../../lib/youtube";
import { SocialLinks } from "../../components/handball/SocialLinks";
import { useSitio } from "../../context/SitioContext";
import { COLISEOS, esDeColiseo, transmisionDe } from "../../lib/coliseos";

// Sin canal configurado (VITE_YOUTUBE_URL) no se muestra el botón: antes
// llevaba a la portada general de YouTube, que no le sirve a nadie.
const YT_CHANNEL = import.meta.env.VITE_YOUTUBE_URL?.trim() || null;

function Reproductor({ t }: { t: Transmision }) {
  return (
    <div className="aspect-video w-full bg-navy">
      <iframe
        className="h-full w-full"
        src={urlEmbed(t.youtube_id)}
        title={t.titulo}
        loading="lazy"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
      />
    </div>
  );
}

export function TransmisionesPage() {
  const { contacto: CONTACTO } = useSitio();
  // Los videos los carga el admin (/admin/transmisiones). El refresco va en
  // segundo plano: no toca los reproductores, así no se corta lo que se ve.
  const { data, loading, error, reload, refrescar } = useAsync(
    () => transmisionesApi.list(),
    [],
  );
  useAutoRefresco(refrescar, { intervalo: 60_000 });

  // Las de los coliseos van en su propia sección, siempre a la vista.
  const otras = data?.filter((t) => !esDeColiseo(t)) ?? [];
  const enVivo = otras.filter((t) => t.en_vivo);
  const videos = otras.filter((t) => !t.en_vivo);

  return (
    <div className="space-y-10">
      <SectionTitle>Transmisiones</SectionTitle>

      {/* 0. Una transmisión fija por coliseo: el admin le cambia el link. */}
      {data && (
        <section aria-labelledby="titulo-canchas" className="space-y-4">
          <h2 id="titulo-canchas" className="heading text-2xl text-navy">
            En vivo por cancha
          </h2>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {COLISEOS.map((c) => {
              const t = transmisionDe(data, c);
              const vivo = t?.en_vivo ?? false;
              return (
                <Card key={c} className={`overflow-hidden ${vivo ? "ring-2 ring-red-500" : ""}`}>
                  {vivo && t ? (
                    <Reproductor t={t} />
                  ) : (
                    <div className="flex aspect-video w-full items-center justify-center bg-navy/90 px-4 text-center text-sm text-cream/80">
                      Sin transmisión en este momento
                    </div>
                  )}
                  <p className="flex items-center gap-2 px-4 py-3 font-semibold text-navy">
                    {vivo && (
                      <span className="text-xs font-bold uppercase text-red-600">● En vivo</span>
                    )}
                    {c}
                  </p>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {/* 1. En vivo ahora */}
      {enVivo.length > 0 && (
        <section aria-labelledby="titulo-en-vivo" className="space-y-4">
          <h2
            id="titulo-en-vivo"
            className="heading flex items-center gap-2 text-2xl text-red-600"
          >
            <span className="relative flex h-3 w-3" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75 motion-reduce:hidden" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-red-600" />
            </span>
            En vivo ahora
          </h2>
          {enVivo.map((t) => (
            <Card key={t.id} className="overflow-hidden ring-2 ring-red-500">
              <Reproductor t={t} />
              <p className="break-words px-4 py-3 font-semibold text-navy">{t.titulo}</p>
            </Card>
          ))}
        </section>
      )}

      {/* 2. Últimas transmisiones */}
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="heading text-2xl text-navy">Últimas transmisiones</h2>
          {YT_CHANNEL && (
            <a
              href={YT_CHANNEL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:bg-red-700 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 focus-visible:ring-offset-cream"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M23 12s0-3.8-.5-5.6a3 3 0 00-2.1-2.1C18.6 3.8 12 3.8 12 3.8s-6.6 0-8.4.5a3 3 0 00-2.1 2.1C1 8.2 1 12 1 12s0 3.8.5 5.6a3 3 0 002.1 2.1c1.8.5 8.4.5 8.4.5s6.6 0 8.4-.5a3 3 0 002.1-2.1C23 15.8 23 12 23 12zM10 15.5v-7l6 3.5-6 3.5z" />
              </svg>
              Ir al canal
            </a>
          )}
        </div>
        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : videos.length === 0 ? (
          <EmptyState
            title={enVivo.length ? "Sin videos anteriores" : "Pronto, las transmisiones"}
            message={
              YT_CHANNEL
                ? "Aquí van a estar los partidos transmitidos. Mientras tanto, sigue el canal de YouTube."
                : "Aquí van a estar los partidos transmitidos."
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {videos.map((t) => (
              <Card key={t.id} className="overflow-hidden">
                <Reproductor t={t} />
                <p className="break-words px-4 py-3 text-sm font-semibold text-navy">
                  {t.titulo}
                </p>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* 3. Redes sociales */}
      <section>
        <h2 className="heading mb-4 text-2xl text-navy">Síguenos en redes</h2>
        <SocialLinks />
      </section>

      {/* 4. Contacto rápido */}
      <section>
        <h2 className="heading mb-4 text-2xl text-navy">Contacto</h2>
        <Card className="flex flex-col gap-3 p-5 text-sm sm:flex-row sm:flex-wrap sm:gap-6">
          <span className="flex items-center gap-2 text-navy">
            {CONTACTO.ubicacion}
          </span>
          {CONTACTO.email && (
            <a
              href={`mailto:${CONTACTO.email}`}
              className="flex items-center gap-2 text-navy hover:text-gold-dark"
            >
              {CONTACTO.email}
            </a>
          )}
        </Card>
      </section>
    </div>
  );
}
