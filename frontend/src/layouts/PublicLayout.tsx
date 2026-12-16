import { Link, NavLink, Outlet } from "react-router-dom";
import { LimiteDeRuta } from "../components/ui/ErrorBoundary";
import { BottomNav } from "../components/handball/BottomNav";
import { EnVivoBanner } from "../components/handball/EnVivoBanner";
import { SiteFooter } from "../components/handball/SiteFooter";
import { useAuth } from "../hooks/useAuth";
import { LOGO_MHC } from "../lib/marca";
import { panelInicial } from "../lib/roles";


const NAV = [
  { to: "/", label: "Inicio", end: true },
  { to: "/fixture", label: "Fixture" },
  { to: "/equipos", label: "Equipos" },
  { to: "/estadisticas", label: "Estadísticas" },
  { to: "/goleadores", label: "Goleadores" },
  { to: "/agenda", label: "Agenda" },
  { to: "/galeria", label: "Galería" },
  { to: "/transmisiones", label: "Transmisiones" },
];

export function PublicLayout() {
  // Con sesión abierta el botón lleva de vuelta al panel que corresponde al
  // rol. Antes decía siempre "Ingreso staff" y mandaba al login, que confundía
  // a quien ya estaba dentro y llegaba acá desde el panel.
  const { isAuthenticated, role } = useAuth();
  const staffHref = isAuthenticated ? panelInicial(role) : "/staff/login";
  // «Entrar» y no «Ingreso staff»: los entrenadores también entran por aquí y
  // no se reconocían como «staff».
  const staffLabel = !isAuthenticated
    ? "Entrar"
    : role === "PLANILLERO"
      ? "Ir a la planilla"
      : role === "DELEGADO"
        ? "Mis equipos"
        : role === "ESTADISTICAS"
          ? "Ir a verificación"
          : "Ir al panel";

  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-navy text-cream">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link
            to="/"
            className="flex items-center rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-navy"
            aria-label="Medellín Handball Cup — Inicio"
          >
            <img src={LOGO_MHC} alt="Medellín Handball Cup" className="h-12 w-auto" />
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-gold text-navy"
                      : "text-cream/80 hover:bg-white/10"
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <Link
            to={staffHref}
            className="shrink-0 rounded-md border border-cream/30 px-3 py-1.5 text-xs font-semibold text-cream/90 hover:bg-white/10"
          >
            {staffLabel}
          </Link>
        </div>
      </header>

      <EnVivoBanner />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        <LimiteDeRuta>
          <Outlet />
        </LimiteDeRuta>
      </main>

      <div className="with-bottom-nav md:pb-0">
        <SiteFooter />
      </div>

      <BottomNav />
    </div>
  );
}
