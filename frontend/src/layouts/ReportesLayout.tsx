import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { LimiteDeRuta } from "../components/ui/ErrorBoundary";
import { Button } from "../components/ui/Button";
import { useAuth } from "../hooks/useAuth";
import { LOGO_MHC } from "../lib/marca";

/** Panel de Estadísticas: verificar actas (y corregirlas) y bajar reportes. */
const PESTANAS = [
  { to: "/reportes/verificacion", label: "Verificación" },
  { to: "/reportes", label: "Reportes", end: true },
];

export function ReportesLayout() {
  const { username, logout } = useAuth();
  const navigate = useNavigate();

  const salir = () => {
    logout();
    navigate("/staff/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <header className="sticky top-0 z-30 bg-navy text-cream">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <Link to="/reportes/verificacion" className="flex min-w-0 items-center gap-2">
            <img src={LOGO_MHC} alt="MHC" className="h-10 w-auto" />
            <span className="heading truncate text-lg leading-none">Estadísticas</span>
          </Link>
          <Button
            variant="outline"
            size="sm"
            onClick={salir}
            className="border-cream/40 bg-transparent text-cream hover:bg-white/15 hover:text-cream focus-visible:ring-cream focus-visible:ring-offset-navy"
          >
            Salir
          </Button>
        </div>
        <nav aria-label="Secciones" className="mx-auto flex max-w-4xl gap-1 px-4 pb-2">
          {PESTANAS.map((p) => (
            <NavLink
              key={p.to}
              to={p.to}
              end={p.end}
              className={({ isActive }) =>
                `rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${
                  isActive ? "bg-gold text-navy" : "text-cream/80 hover:bg-white/10"
                }`
              }
            >
              {p.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">
        <LimiteDeRuta>
          <Outlet />
        </LimiteDeRuta>
      </main>

      <footer className="space-y-1 py-4 text-center text-xs text-navy/50">
        {username && <p>Entraste como {username}</p>}
        <p>
          <Link to="/" className="hover:text-gold-dark">
            Sitio del torneo
          </Link>
        </p>
      </footer>
    </div>
  );
}
