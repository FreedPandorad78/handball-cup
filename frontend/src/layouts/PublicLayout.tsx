import { Link, NavLink, Outlet } from "react-router-dom";
import { BottomNav } from "../components/handball/BottomNav";

const LOGO = "https://plotcom.com/mhc2023/appmhc/logoTrans.png";

const NAV = [
  { to: "/", label: "Inicio", end: true },
  { to: "/fixture", label: "Fixture" },
  { to: "/equipos", label: "Equipos" },
  { to: "/estadisticas", label: "Estadísticas" },
  { to: "/agenda", label: "Agenda" },
  { to: "/transmisiones", label: "Transmisiones" },
];

export function PublicLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-navy text-cream">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link to="/" className="flex items-center gap-2">
            <img src={LOGO} alt="Medellín Handball Cup" className="h-9 w-auto" />
            <span className="heading hidden text-xl leading-none text-cream sm:block">
              Medellín Handball Cup
            </span>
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
            to="/admin/login"
            className="rounded-md border border-cream/30 px-3 py-1.5 text-xs font-semibold text-cream/90 hover:bg-white/10"
          >
            Admin
          </Link>
        </div>
      </header>

      <main className="with-bottom-nav mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        <Outlet />
      </main>

      <footer className="hidden border-t border-navy/10 py-6 text-center text-xs text-navy/60 md:block">
        © {new Date().getFullYear()} Medellín Handball Cup
      </footer>

      <BottomNav />
    </div>
  );
}
