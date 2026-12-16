import { useSitio } from "../../context/SitioContext";
import {
  DESARROLLADOR,
  TESTER,
  mailtoSoporte,
} from "../../lib/social";
import { SOCIAL_ICON } from "./socialIcons";
import { LOGO_MHC } from "../../lib/marca";
import { APOYOS, type Apoyo } from "../../lib/apoyos";
import { REGLAMENTO_URL } from "../../lib/reglamento";

/** Logo en un recuadro blanco: el pie es oscuro y los logos vienen sobre blanco. */
function LogoApoyo({ apoyo }: { apoyo: Apoyo }) {
  const img = (
    <img
      src={apoyo.logo}
      alt={apoyo.nombre}
      width={apoyo.ancho}
      height={apoyo.alto}
      loading="lazy"
      decoding="async"
      className="h-8 w-auto max-w-[8.5rem] object-contain sm:h-10 sm:max-w-[10rem]"
    />
  );
  const caja = "flex h-12 items-center justify-center rounded-lg bg-white px-3 sm:h-14";
  return apoyo.url ? (
    <a href={apoyo.url} target="_blank" rel="noreferrer noopener" title={apoyo.nombre}
       className={`${caja} transition-transform hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold`}>
      {img}
    </a>
  ) : (
    <span className={caja} title={apoyo.nombre}>{img}</span>
  );
}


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
            <img src={LOGO_MHC} alt="Medellín Handball Cup" className="h-12 w-auto" />
            <span className="heading text-xl leading-none">Medellín Handball Cup</span>
          </div>
          <p className="mt-3 max-w-xs text-sm text-cream/60">
            Torneo internacional de balonmano. Resultados, fixture, equipos y
            estadísticas en un solo lugar.
          </p>
          <a
            href={REGLAMENTO_URL}
            target="_blank"
            rel="noopener"
            className="mt-4 inline-flex items-center gap-2 rounded-md border border-gold/40 px-3 py-2 text-sm font-semibold text-gold transition-colors hover:bg-gold hover:text-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          >
            <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinejoin="round" d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
              <path strokeLinejoin="round" d="M14 3v5h5" />
              <path strokeLinecap="round" d="M9 13h6M9 17h4" />
            </svg>
            Reglamento del torneo (PDF)
          </a>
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

      {APOYOS.length > 0 && (
        <section aria-labelledby="apoyos" className="border-t border-white/10">
          <div className="mx-auto max-w-5xl px-4 py-6">
            <h3 id="apoyos" className="text-center text-xs font-bold uppercase tracking-[0.2em] text-cream/50">
              Con el apoyo de
            </h3>
            <ul className="mt-4 flex flex-wrap items-center justify-center gap-3">
              {APOYOS.map((a) => (
                <li key={a.logo}>
                  <LogoApoyo apoyo={a} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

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
