import { CONTACTO, SOCIALS } from "../../lib/social";
import { SOCIAL_ICON } from "./socialIcons";

const LOGO = "https://plotcom.com/mhc2023/appmhc/logoTrans.png";

export function SiteFooter() {
  const whatsappHref = CONTACTO.whatsapp
    ? `https://wa.me/${CONTACTO.whatsapp.replace(/[^0-9]/g, "")}`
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
            Torneo internacional de balonmano. Resultados, fixture, equipos y
            estadísticas en un solo lugar.
          </p>
        </div>

        <div>
          <h3 className="heading text-lg text-gold">Contacto</h3>
          <ul className="mt-3 space-y-2 text-sm text-cream/70">
            <li className="flex items-center gap-2">
              <span aria-hidden="true">📍</span>
              {CONTACTO.ubicacion}
            </li>
            {CONTACTO.email ? (
              <li className="flex items-center gap-2">
                <span aria-hidden="true">✉️</span>
                <a
                  href={`mailto:${CONTACTO.email}`}
                  className="hover:text-gold focus:outline-none focus-visible:underline"
                >
                  {CONTACTO.email}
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
                  {CONTACTO.whatsapp}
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
          {/* Mismas redes que la página "Media y Redes": ambas leen SOCIALS. */}
          {SOCIALS.length === 0 ? (
            <p className="mt-3 text-sm text-cream/40">
              Las redes oficiales se anunciarán pronto.
            </p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-3">
              {SOCIALS.map((s) => (
                <a
                  key={s.key}
                  href={s.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  aria-label={s.nombre}
                  title={s.nombre}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 p-2.5 text-cream transition-colors hover:bg-gold hover:text-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-navy"
                >
                  {SOCIAL_ICON[s.key]}
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="border-t border-white/10 py-4 text-center text-xs text-cream/50">
        <p>
          © {new Date().getFullYear()} Medellín Handball Cup · Todos los derechos
          reservados
        </p>
        <p className="mt-1.5">
          Desarrollado por{" "}
          <span className="font-semibold text-cream/70">David Orozco Reales</span>
          <span className="mx-1.5 text-cream/30" aria-hidden="true">
            ·
          </span>
          Testeado por{" "}
          <span className="font-semibold text-cream/70">
            Jose David Galvan Valencia
          </span>
        </p>
      </div>
    </footer>
  );
}
