import type { ReactNode } from "react";

const LOGO = "https://plotcom.com/mhc2023/appmhc/logoTrans.png";

const env = import.meta.env;
const INSTAGRAM = env.VITE_INSTAGRAM_URL ?? "";
const FACEBOOK = env.VITE_FACEBOOK_URL ?? "";
const YOUTUBE = env.VITE_YOUTUBE_URL ?? "";
const WHATSAPP = env.VITE_WHATSAPP ?? "";
const EMAIL = env.VITE_EMAIL ?? "";
const UBICACION = env.VITE_UBICACION ?? "Medellín, Colombia";

function IconLink({
  href,
  label,
  children,
}: {
  href: string;
  label: string;
  children: ReactNode;
}) {
  // Placeholder elegante si el dato aún no está configurado.
  if (!href) {
    return (
      <span
        className="flex h-10 w-10 items-center justify-center rounded-full bg-white/5 text-cream/25"
        title={`${label} (próximamente)`}
        aria-hidden="true"
      >
        {children}
      </span>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      aria-label={label}
      className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-cream transition-colors hover:bg-gold hover:text-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-navy"
    >
      {children}
    </a>
  );
}

const ic = "h-5 w-5";

export function SiteFooter() {
  const whatsappHref = WHATSAPP
    ? `https://wa.me/${WHATSAPP.replace(/[^0-9]/g, "")}`
    : "";

  return (
    <footer className="mt-10 border-t-2 border-gold bg-navy text-cream">
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:grid-cols-3">
        <div>
          <div className="flex items-center gap-2">
            <img src={LOGO} alt="Medellín Handball Cup" className="h-10 w-auto" />
            <span className="heading text-xl leading-none">Medellín Handball Cup</span>
          </div>
          <p className="mt-3 max-w-xs text-sm text-cream/60">
            Torneo universitario de balonmano. Resultados, fixture, equipos y
            estadísticas en un solo lugar.
          </p>
        </div>

        <div>
          <h3 className="heading text-lg text-gold">Contacto</h3>
          <ul className="mt-3 space-y-2 text-sm text-cream/70">
            <li className="flex items-center gap-2">
              <span aria-hidden="true">📍</span>
              {UBICACION}
            </li>
            {EMAIL ? (
              <li className="flex items-center gap-2">
                <span aria-hidden="true">✉️</span>
                <a
                  href={`mailto:${EMAIL}`}
                  className="hover:text-gold focus:outline-none focus-visible:underline"
                >
                  {EMAIL}
                </a>
              </li>
            ) : (
              <li className="flex items-center gap-2 text-cream/40">
                <span aria-hidden="true">✉️</span>
                Correo próximamente
              </li>
            )}
            {whatsappHref ? (
              <li className="flex items-center gap-2">
                <span aria-hidden="true">📱</span>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="hover:text-gold focus:outline-none focus-visible:underline"
                >
                  {WHATSAPP}
                </a>
              </li>
            ) : (
              <li className="flex items-center gap-2 text-cream/40">
                <span aria-hidden="true">📱</span>
                WhatsApp próximamente
              </li>
            )}
          </ul>
        </div>

        <div>
          <h3 className="heading text-lg text-gold">Síguenos</h3>
          <div className="mt-3 flex gap-3">
            <IconLink href={INSTAGRAM} label="Instagram">
              <svg className={ic} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2.2c3.2 0 3.6 0 4.9.1 1.2.1 1.8.3 2.2.4.6.2 1 .5 1.4.9.4.4.7.8.9 1.4.2.4.4 1 .4 2.2.1 1.3.1 1.7.1 4.9s0 3.6-.1 4.9c-.1 1.2-.3 1.8-.4 2.2-.2.6-.5 1-.9 1.4-.4.4-.8.7-1.4.9-.4.2-1 .4-2.2.4-1.3.1-1.7.1-4.9.1s-3.6 0-4.9-.1c-1.2-.1-1.8-.3-2.2-.4-.6-.2-1-.5-1.4-.9-.4-.4-.7-.8-.9-1.4-.2-.4-.4-1-.4-2.2C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.9c.1-1.2.3-1.8.4-2.2.2-.6.5-1 .9-1.4.4-.4.8-.7 1.4-.9.4-.2 1-.4 2.2-.4C8.4 2.2 8.8 2.2 12 2.2zm0 1.8c-3.1 0-3.5 0-4.7.1-.9 0-1.4.2-1.7.3-.4.2-.7.4-1 .7-.3.3-.5.6-.7 1-.1.3-.3.8-.3 1.7-.1 1.2-.1 1.6-.1 4.7s0 3.5.1 4.7c0 .9.2 1.4.3 1.7.2.4.4.7.7 1 .3.3.6.5 1 .7.3.1.8.3 1.7.3 1.2.1 1.6.1 4.7.1s3.5 0 4.7-.1c.9 0 1.4-.2 1.7-.3.4-.2.7-.4 1-.7.3-.3.5-.6.7-1 .1-.3.3-.8.3-1.7.1-1.2.1-1.6.1-4.7s0-3.5-.1-4.7c0-.9-.2-1.4-.3-1.7-.2-.4-.4-.7-.7-1-.3-.3-.6-.5-1-.7-.3-.1-.8-.3-1.7-.3-1.2-.1-1.6-.1-4.7-.1zm0 3.1a4.9 4.9 0 110 9.8 4.9 4.9 0 010-9.8zm0 1.8a3.1 3.1 0 100 6.2 3.1 3.1 0 000-6.2zm5.1-.9a1.15 1.15 0 110 2.3 1.15 1.15 0 010-2.3z" />
              </svg>
            </IconLink>
            <IconLink href={FACEBOOK} label="Facebook">
              <svg className={ic} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M22 12a10 10 0 10-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.5h-1.2c-1.2 0-1.6.8-1.6 1.6V12h2.7l-.4 2.9h-2.3v7A10 10 0 0022 12z" />
              </svg>
            </IconLink>
            <IconLink href={YOUTUBE} label="YouTube">
              <svg className={ic} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M23 12s0-3.8-.5-5.6a3 3 0 00-2.1-2.1C18.6 3.8 12 3.8 12 3.8s-6.6 0-8.4.5a3 3 0 00-2.1 2.1C1 8.2 1 12 1 12s0 3.8.5 5.6a3 3 0 002.1 2.1c1.8.5 8.4.5 8.4.5s6.6 0 8.4-.5a3 3 0 002.1-2.1C23 15.8 23 12 23 12zM10 15.5v-7l6 3.5-6 3.5z" />
              </svg>
            </IconLink>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10 py-4 text-center text-xs text-cream/50">
        © {new Date().getFullYear()} Medellín Handball Cup · Todos los derechos
        reservados
      </div>
    </footer>
  );
}
