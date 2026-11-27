import { useSitio } from "../../context/SitioContext";
import {
  DESARROLLADOR,
  TESTER,
  mailtoSoporte,
} from "../../lib/social";
import { SOCIAL_ICON } from "./socialIcons";
import { LOGO_MHC } from "../../lib/marca";


export function SiteFooter() {
  // Lo que se edite en «Datos del torneo» se ve aquí al instante.
  const { contacto: CONTACTO, redes: SOCIALS } = useSitio();
  // El nombre solo se enlaza si hay un perfil real (GitHub/LinkedIn). El correo
  // va aparte y en texto plano, no escondido tras un enlace.
  const perfilDev = DESARROLLADOR.github || DESARROLLADOR.linkedin;

  return (
    <footer className="mt-10 border-t-2 border-gold bg-navy text-cream">
      <div className="mx-auto grid grid-cols-1 max-w-5xl gap-8 px-4 py-10 sm:grid-cols-3">
        <div>
          <div className="flex items-center gap-2">
            <img src={LOGO_MHC} alt="Medellín Handball Cup" className="h-10 w-auto" />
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
              {CONTACTO.ubicacion}
            </li>
            {CONTACTO.email ? (
              <li className="flex items-center gap-2">
                <a
                  href={`mailto:${CONTACTO.email}`}
                  className="min-w-0 break-all hover:text-gold focus:outline-none focus-visible:underline"
                >
                  {CONTACTO.email}
                </a>
              </li>
            ) : (
              <li className="flex items-center gap-2 text-cream/40">
                Correo próximamente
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
          {perfilDev ? (
            <a
              href={perfilDev}
              target="_blank"
              rel="noreferrer noopener"
              className="font-semibold text-cream/70 underline decoration-cream/20 underline-offset-2 hover:text-gold"
            >
              {DESARROLLADOR.nombre}
            </a>
          ) : (
            <span className="font-semibold text-cream/70">
              {DESARROLLADOR.nombre}
            </span>
          )}
          <span className="mx-1.5 text-cream/30" aria-hidden="true">
            ·
          </span>
          Testeado por{" "}
          <span className="font-semibold text-cream/70">{TESTER.nombre}</span>
        </p>

        {/* Canal técnico, separado del de la organización. Se muestra la
            dirección literal: un mailto no abre nada si el equipo no tiene
            cliente de correo, y entonces el enlace parece roto. Así siempre se
            puede leer y copiar. */}
        {DESARROLLADOR.email && (
          <p className="mt-1.5">
            ¿Algo no funciona en el sitio? Escribe a{" "}
            <a
              href={mailtoSoporte()}
              className="select-all font-semibold text-gold/90 underline decoration-gold/30 underline-offset-2 hover:text-gold"
            >
              {DESARROLLADOR.email}
            </a>
          </p>
        )}
      </div>
    </footer>
  );
}
