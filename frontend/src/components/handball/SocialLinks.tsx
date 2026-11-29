import { type SocialKey } from "../../lib/social";
import { useSitio } from "../../context/SitioContext";
import { SOCIAL_ICON } from "./socialIcons";
import { Card } from "../ui/Card";

const BRAND: Record<SocialKey, string> = {
  youtube: "bg-red-600",
  instagram: "bg-gradient-to-br from-[#feda75] via-[#d62976] to-[#4f5bd5]",
  facebook: "bg-[#1877f2]",
  tiktok: "bg-navy",
  twitter: "bg-navy",
};

export function SocialLinks() {
  const { redes: SOCIALS } = useSitio();
  if (SOCIALS.length === 0) {
    return (
      <Card className="p-6 text-center text-sm text-navy/60">
        Las redes oficiales se anunciarán pronto.
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {SOCIALS.map((s) => (
        <a
          key={s.key}
          href={s.url}
          target="_blank"
          rel="noopener noreferrer"
          className="group rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          aria-label={`Abrir ${s.nombre}`}
        >
          <Card className="flex items-center gap-3 p-4 transition-transform group-hover:-translate-y-0.5">
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white ${BRAND[s.key]}`}
            >
              <span className="h-6 w-6">{SOCIAL_ICON[s.key]}</span>
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-navy">{s.nombre}</p>
              {s.handle && (
                <p className="truncate text-sm text-navy/60">{s.handle}</p>
              )}
            </div>
            <span
              className="heading text-lg text-gold-dark transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            >
              →
            </span>
          </Card>
        </a>
      ))}
    </div>
  );
}
