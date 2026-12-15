import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { REGLAMENTO_URL } from "../../lib/reglamento";

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
}

const iconClass = "h-5 w-5";

const ICONOS = {
  inicio: (
    <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 11l9-7 9 7M5 10v10h14V10" />
    </svg>
  ),
  fixture: (
    <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path strokeLinecap="round" d="M3 9h18M8 2v4M16 2v4" />
    </svg>
  ),
  equipos: (
    <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <circle cx="9" cy="8" r="3" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 20a6 6 0 0112 0M16 6a3 3 0 010 6m5 8a5 5 0 00-4-4.9" />
    </svg>
  ),
  stats: (
    <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </svg>
  ),
  goles: (
    <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <circle cx="12" cy="12" r="9" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 7.5l2.6 1.9-1 3.1h-3.2l-1-3.1L12 7.5zM12 3v4.5M4.2 9.6l3.9 2.9M19.8 9.6l-3.9 2.9M7.5 19.2l1.9-6.1M16.5 19.2l-1.9-6.1" />
    </svg>
  ),
  agenda: (
    <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path strokeLinecap="round" d="M8 8h8M8 12h8M8 16h5" />
    </svg>
  ),
  reglamento: (
    <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path strokeLinejoin="round" d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path strokeLinejoin="round" d="M14 3v5h5" />
      <path strokeLinecap="round" d="M9 13h6M9 17h4" />
    </svg>
  ),
  galeria: (
    <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M21 15l-5-5L5 21" />
    </svg>
  ),
  transmisiones: (
    <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <rect x="2" y="5" width="20" height="14" rx="3" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M10 9l5 3-5 3V9z" />
    </svg>
  ),
  mas: (
    <svg className={iconClass} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </svg>
  ),
};

/**
 * Barra inferior (solo móvil). Cinco destinos fijos y el resto en «Más».
 *
 * Antes tenía siete ítems: a 390px quedaban ~55px cada uno, y aun así **Agenda
 * no entraba**. Como la barra superior está oculta en móvil (`md:flex`) y el
 * footer no tiene enlaces, la agenda del torneo era inalcanzable desde un
 * celular salvo escribiendo la URL — justo lo que alguien busca en el coliseo
 * para saber a qué hora juega su equipo.
 */
// Transmisiones va al centro: es de lo que más se busca durante el torneo.
// Goleadores pasa a «Más» (también se llega desde Posiciones); con seis ítems
// cada uno quedaba en ~60 px y «Transmisiones» no cabía.
const PRINCIPALES: NavItem[] = [
  { to: "/", label: "Inicio", icon: ICONOS.inicio },
  { to: "/fixture", label: "Fixture", icon: ICONOS.fixture },
  { to: "/transmisiones", label: "Transmisiones", icon: ICONOS.transmisiones },
  { to: "/estadisticas", label: "Posiciones", icon: ICONOS.stats },
];

const SECUNDARIOS: NavItem[] = [
  { to: "/goleadores", label: "Goleadores", icon: ICONOS.goles },
  { to: "/equipos", label: "Equipos", icon: ICONOS.equipos },
  { to: "/agenda", label: "Agenda", icon: ICONOS.agenda },
  { to: "/galeria", label: "Galería", icon: ICONOS.galeria },
];

const claseItem = (activo: boolean) =>
  `flex min-h-[52px] flex-col items-center justify-center gap-0.5 px-0.5 text-[10px] font-medium leading-tight tracking-tight max-[339px]:text-[9px] transition-colors ${
    activo ? "text-gold" : "text-cream/60 hover:text-cream"
  }`;

export function BottomNav() {
  const [menuAbierto, setMenuAbierto] = useState(false);
  const { pathname } = useLocation();

  // Navegar cierra el menú: si no, queda tapando la página recién abierta.
  useEffect(() => setMenuAbierto(false), [pathname]);

  useEffect(() => {
    if (!menuAbierto) return;
    const alEscape = (e: KeyboardEvent) => e.key === "Escape" && setMenuAbierto(false);
    document.addEventListener("keydown", alEscape);
    return () => document.removeEventListener("keydown", alEscape);
  }, [menuAbierto]);

  const enSecundarios = SECUNDARIOS.some((i) => pathname.startsWith(i.to));

  return (
    <>
      {menuAbierto && (
        <div
          className="fixed inset-0 z-40 bg-navy/50 md:hidden"
          onClick={() => setMenuAbierto(false)}
          aria-hidden="true"
        />
      )}

      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-navy/10 bg-navy/95 backdrop-blur md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
        aria-label="Navegación principal"
      >
        {menuAbierto && (
          <div
            id="menu-mas"
            className="border-b border-white/10 px-2 py-2"
            role="menu"
          >
            <ul className="grid grid-cols-2 gap-1">
              {SECUNDARIOS.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    role="menuitem"
                    className={({ isActive }) =>
                      `flex min-h-[48px] items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-gold text-navy"
                          : "text-cream/80 hover:bg-white/10"
                      }`
                    }
                  >
                    {item.icon}
                    {item.label}
                  </NavLink>
                </li>
              ))}
              {/* El reglamento es un PDF: se abre en otra pestaña con el visor del celular. */}
              <li className="col-span-2">
                <a
                  href={REGLAMENTO_URL}
                  target="_blank"
                  rel="noopener"
                  role="menuitem"
                  className="flex min-h-[48px] items-center gap-2 rounded-lg px-3 text-sm font-medium text-cream/80 transition-colors hover:bg-white/10"
                >
                  {ICONOS.reglamento}
                  Reglamento del torneo
                  <span className="ml-auto text-[10px] font-semibold uppercase tracking-wider text-cream/40">PDF</span>
                </a>
              </li>
            </ul>
          </div>
        )}

        {/* Cinco columnas iguales: con flex, «Transmisiones» ensanchaba la suya y
            los íconos quedaban disparejos. */}
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {PRINCIPALES.map((item) => (
            <li key={item.to} className="min-w-0">
              <NavLink
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) => claseItem(isActive)}
              >
                {item.icon}
                {item.label}
              </NavLink>
            </li>
          ))}
          <li className="min-w-0">
            <button
              type="button"
              onClick={() => setMenuAbierto((v) => !v)}
              // Se marca activo también cuando estás en una sección de adentro,
              // para que la barra nunca quede sin ningún destino resaltado.
              className={`w-full ${claseItem(menuAbierto || enSecundarios)}`}
              aria-expanded={menuAbierto}
              aria-controls="menu-mas"
              aria-haspopup="menu"
            >
              {ICONOS.mas}
              Más
            </button>
          </li>
        </ul>
      </nav>
    </>
  );
}
