import { SectionTitle } from "../../components/ui/SectionTitle";
import { Card } from "../../components/ui/Card";

const YT_CHANNEL =
  import.meta.env.VITE_YOUTUBE_URL ?? "https://www.youtube.com";

// Reemplazar por IDs reales de videos del torneo.
const VIDEOS: { id: string; titulo: string }[] = [
  { id: "dQw4w9WgXcQ", titulo: "Resumen edición anterior" },
  { id: "5qap5aO4i9A", titulo: "Mejores jugadas" },
];

export function TransmisionesPage() {
  return (
    <div className="space-y-6">
      <SectionTitle>Transmisiones</SectionTitle>

      <Card className="flex flex-col items-start gap-3 p-6">
        <p className="text-sm text-navy/70">
          Sigue los partidos en vivo y revive las transmisiones en nuestro canal
          oficial de YouTube.
        </p>
        <a
          href={YT_CHANNEL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-red-700 hover:shadow-md active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 focus-visible:ring-offset-cream"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
            <path d="M23 12s0-3.8-.5-5.6a3 3 0 00-2.1-2.1C18.6 3.8 12 3.8 12 3.8s-6.6 0-8.4.5a3 3 0 00-2.1 2.1C1 8.2 1 12 1 12s0 3.8.5 5.6a3 3 0 002.1 2.1c1.8.5 8.4.5 8.4.5s6.6 0 8.4-.5a3 3 0 002.1-2.1C23 15.8 23 12 23 12zM10 15.5v-7l6 3.5-6 3.5z" />
          </svg>
          Ir al canal de YouTube
        </a>
      </Card>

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
            <p className="px-4 py-3 text-sm font-semibold text-navy">
              {v.titulo}
            </p>
          </Card>
        ))}
      </div>
    </div>
  );
}
