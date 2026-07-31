import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { Button } from "../components/ui/Button";

const LOGO = "https://plotcom.com/mhc2023/appmhc/logoTrans.png";

const NAV = [
  { to: "/admin/dashboard", label: "Dashboard" },
  { to: "/admin/equipos", label: "Equipos" },
  { to: "/admin/jugadores", label: "Jugadores" },
  { to: "/admin/partidos", label: "Partidos" },
  { to: "/admin/planilla", label: "Planilla" },
];

export function AdminLayout() {
  const { username, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/admin/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <header className="sticky top-0 z-30 bg-navy text-cream">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-2">
            <img src={LOGO} alt="MHC" className="h-8 w-auto" />
            <span className="heading text-lg leading-none">Panel Admin</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-cream/70 sm:inline">
              {username}
            </span>
            <Button variant="ghost" size="sm" onClick={handleLogout}
              className="border-cream/30 text-cream hover:bg-white/10">
              Salir
            </Button>
          </div>
        </div>
        <nav className="border-t border-white/10">
          <div className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-2 py-1">
            {NAV.map((item) => (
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
        <Outlet />
      </main>

      <footer className="py-4 text-center text-xs text-navy/40">
        <Link to="/" className="hover:text-gold-dark">
          ← Volver al sitio público
        </Link>
      </footer>
    </div>
  );
}
