import type { ReactNode } from "react";
import { SOCIALS, type SocialKey } from "../../lib/social";
import { Card } from "../ui/Card";

const ICON: Record<SocialKey, ReactNode> = {
  youtube: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6" aria-hidden="true">
      <path d="M23 12s0-3.8-.5-5.6a3 3 0 00-2.1-2.1C18.6 3.8 12 3.8 12 3.8s-6.6 0-8.4.5a3 3 0 00-2.1 2.1C1 8.2 1 12 1 12s0 3.8.5 5.6a3 3 0 002.1 2.1c1.8.5 8.4.5 8.4.5s6.6 0 8.4-.5a3 3 0 002.1-2.1C23 15.8 23 12 23 12zM10 15.5v-7l6 3.5-6 3.5z" />
    </svg>
  ),
  instagram: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6" aria-hidden="true">
      <path d="M12 2.2c3.2 0 3.6 0 4.9.1 1.2.1 1.8.3 2.2.4.6.2 1 .5 1.4.9.4.4.7.8.9 1.4.2.4.4 1 .4 2.2.1 1.3.1 1.7.1 4.9s0 3.6-.1 4.9c-.1 1.2-.3 1.8-.4 2.2-.2.6-.5 1-.9 1.4-.4.4-.8.7-1.4.9-.4.2-1 .4-2.2.4-1.3.1-1.7.1-4.9.1s-3.6 0-4.9-.1c-1.2-.1-1.8-.3-2.2-.4a3.9 3.9 0 01-1.4-.9 3.9 3.9 0 01-.9-1.4c-.2-.4-.4-1-.4-2.2C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.9c.1-1.2.3-1.8.4-2.2.2-.6.5-1 .9-1.4.4-.4.8-.7 1.4-.9.4-.2 1-.4 2.2-.4C8.4 2.2 8.8 2.2 12 2.2zm0 3.6a6.2 6.2 0 100 12.4 6.2 6.2 0 000-12.4zm0 10.2a4 4 0 110-8 4 4 0 010 8zm6.4-10.4a1.44 1.44 0 11-2.88 0 1.44 1.44 0 012.88 0z" />
    </svg>
  ),
  facebook: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6" aria-hidden="true">
      <path d="M22 12a10 10 0 10-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.5h-1.2c-1.2 0-1.6.8-1.6 1.6V12h2.7l-.4 2.9h-2.3v7A10 10 0 0022 12z" />
    </svg>
  ),
  tiktok: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6" aria-hidden="true">
      <path d="M16.5 3c.3 2.3 1.6 3.7 3.8 3.9v2.6c-1.3.1-2.5-.3-3.8-1v6.2c0 4-2.9 6.3-6 6.3-3 0-5.4-2.3-5.4-5.4 0-3.2 2.6-5.4 6-5.1v2.8c-.4-.1-.9-.2-1.3-.2-1.3 0-2.3 1-2.3 2.4 0 1.4 1 2.5 2.4 2.5 1.4 0 2.5-1.1 2.5-3.2V3h1.9z" />
    </svg>
  ),
  twitter: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
      <path d="M18.9 2h3.3l-7.2 8.2L23 22h-6.6l-5.2-6.8L5.3 22H2l7.7-8.8L2 2h6.8l4.7 6.2L18.9 2zm-1.2 18h1.8L7.4 3.8H5.5L17.7 20z" />
    </svg>
  ),
};

const BRAND: Record<SocialKey, string> = {
  youtube: "bg-red-600",
  instagram: "bg-gradient-to-br from-[#feda75] via-[#d62976] to-[#4f5bd5]",
  facebook: "bg-[#1877f2]",
  tiktok: "bg-navy",
  twitter: "bg-navy",
};

export function SocialLinks() {
  if (SOCIALS.length === 0) {
    return (
      <Card className="p-6 text-center text-sm text-navy/60">
        Las redes oficiales se anunciarán pronto.
      </Card>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
              {ICON[s.key]}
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
