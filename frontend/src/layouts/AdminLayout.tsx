import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { LimiteDeRuta } from "../components/ui/ErrorBoundary";
import { useAuth } from "../hooks/useAuth";
import { Button } from "../components/ui/Button";
import { LOGO_MHC } from "../lib/marca";
import { ROL_LABEL } from "../lib/roles";


// `soloAdmin`: manejar cuentas (planilleros y cuentas del panel) es lo único
// que el organizador no puede hacer. El backend también lo bloquea.
const NAV = [
  { to: "/admin/dashboard", label: "Dashboard" },
  { to: "/admin/inscripciones", label: "Inscripciones" },
  { to: "/admin/equipos", label: "Equipos" },
  { to: "/admin/jugadores", label: "Jugadores" },
  { to: "/admin/importar", label: "Importar" },
  { to: "/admin/fixture", label: "Fixture" },
  { to: "/admin/partidos", label: "Partidos" },
  { to: "/admin/planilla", label: "Planilla" },
  { to: "/admin/transmisiones", label: "Transmisiones" },
  { to: "/admin/galeria", label: "Galería" },
  { to: "/admin/agenda", label: "Agenda" },
  { to: "/admin/reportes", label: "Reportes" },
  { to: "/admin/planilleros", label: "Planilleros", soloAdmin: true },
  { to: "/admin/cuentas", label: "Cuentas", soloAdmin: true },
  { to: "/admin/guia-organizador", label: "Guías" },
];

export function AdminLayout() {
  const { username, role, isAdmin, logout } = useAuth();
  const nav = NAV.filter((item) => isAdmin || !item.soloAdmin);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/staff/login", { replace: true });
  };

  // --alto-cabecera lo consume la planilla para pegar su barra justo debajo.
  // Va en la raíz porque las variables CSS se heredan hacia abajo, no entre
  // hermanos. El panel admin tiene DOS filas (marca + navegación).
  return (
    <div
      className="flex min-h-screen flex-col bg-cream"
      style={{ ["--alto-cabecera" as string]: "5.75rem" }}
    >
      <header className="sticky top-0 z-30 bg-navy text-cream">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-2">
            <img src={LOGO_MHC} alt="MHC" className="h-8 w-auto" />
            <span className="heading text-lg leading-none">Panel Admin</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-cream/70 sm:inline">
              {username}
              {role ? ` · ${ROL_LABEL[role]}` : ""}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              className="border-cream/40 bg-transparent text-cream hover:bg-white/15 hover:text-cream focus-visible:ring-cream focus-visible:ring-offset-navy"
              leftIcon={
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M16 17l5-5-5-5M21 12H9M12 19H6a2 2 0 01-2-2V7a2 2 0 012-2h6"
                  />
                </svg>
              }
            >
              Salir
            </Button>
          </div>
        </div>
        <nav className="border-t border-white/10">
          <div className="sin-barra mx-auto flex max-w-5xl gap-1 overflow-x-auto px-2 py-1">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive ? "bg-gold text-navy" : "text-cream/80 hover:bg-white/10"
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        <LimiteDeRuta>
          <Outlet />
        </LimiteDeRuta>
      </main>

      <footer className="py-4 text-center text-xs text-navy/40">
        <Link to="/" className="hover:text-gold-dark">
          ← Volver al sitio público
        </Link>
      </footer>
    </div>
  );
}
