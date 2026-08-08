import { SectionTitle } from "../../components/ui/SectionTitle";
import { Card } from "../../components/ui/Card";
import { SocialLinks } from "../../components/handball/SocialLinks";
import { CONTACTO } from "../../lib/social";

const YT_CHANNEL = import.meta.env.VITE_YOUTUBE_URL ?? "https://www.youtube.com";

// Videos del torneo. El `id` es el parámetro v= de la URL de YouTube:
//   https://www.youtube.com/watch?v=rhUEX9iYZOQ  ->  rhUEX9iYZOQ
const VIDEOS: { id: string; titulo: string }[] = [
  { id: "u3lc4-hHX4A", titulo: "Resumen edición anterior" },
  { id: "RjIOr_wV95I", titulo: "Mejores jugadas" },
];

const whatsappHref = CONTACTO.whatsapp
  ? `https://wa.me/${CONTACTO.whatsapp.replace(/[^0-9]/g, "")}`
  : "";

export function TransmisionesPage() {
  return (
    <div className="space-y-10">
      <SectionTitle>Media y Redes</SectionTitle>

      {/* 1. Transmisiones / últimos videos */}
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="heading text-2xl text-navy">Últimas transmisiones</h2>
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
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {VIDEOS.map((v) => (
            <Card key={v.id} className="overflow-hidden">
              <div className="aspect-video w-full">
                <iframe
                  className="h-full w-full"
                  src={`https://www.youtube.com/embed/${v.id}`}
                  title={v.titulo}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
              <p className="px-4 py-3 text-sm font-semibold text-navy">{v.titulo}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* 2. Redes sociales */}
      <section>
        <h2 className="heading mb-4 text-2xl text-navy">Síguenos en redes</h2>
        <SocialLinks />
      </section>

      {/* 3. Contacto rápido */}
      <section>
        <h2 className="heading mb-4 text-2xl text-navy">Contacto</h2>
        <Card className="flex flex-col gap-3 p-5 text-sm sm:flex-row sm:flex-wrap sm:gap-6">
          <span className="flex items-center gap-2 text-navy">
            <span aria-hidden="true">📍</span> {CONTACTO.ubicacion}
          </span>
          {CONTACTO.email && (
            <a
              href={`mailto:${CONTACTO.email}`}
              className="flex items-center gap-2 text-navy hover:text-gold-dark"
            >
              <span aria-hidden="true">✉️</span> {CONTACTO.email}
            </a>
          )}
          {whatsappHref && (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-navy hover:text-gold-dark"
            >
              <span aria-hidden="true">📱</span> {CONTACTO.whatsapp}
            </a>
          )}
        </Card>
      </section>
    </div>
  );
}
