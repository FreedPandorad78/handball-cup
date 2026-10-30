import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { InstalarApp } from "../components/handball/InstalarApp";
import { LimiteDeRuta } from "../components/ui/ErrorBoundary";
import { useAuth } from "../hooks/useAuth";
import { Button } from "../components/ui/Button";
import { LOGO_MHC } from "../lib/marca";

const ROL_LABEL: Record<string, string> = {
  ADMIN: "Organizador",
  PLANILLERO: "Planillero",
};


/** Layout mínimo para el planillero: solo su panel de planilla. */
export function StaffLayout() {
  const { username, role, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/staff/login", { replace: true });
  };

  // Ver AdminLayout: acá la cabecera es de una sola fila, más baja.
  return (
    <div
      className="flex min-h-screen flex-col bg-cream"
      style={{ ["--alto-cabecera" as string]: "3.75rem" }}
    >
      <header className="sticky top-0 z-30 bg-navy text-cream">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-2">
            <img src={LOGO_MHC} alt="MHC" className="h-8 w-auto" />
            <span className="heading text-lg leading-none">Planilla</span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            {/* El rol se lee de la sesión: un organizador que llegue acá por un
                enlace directo no debe verse etiquetado como planillero. */}
            <span className="hidden text-xs text-cream/70 sm:inline">
              {username}
              {role ? ` · ${ROL_LABEL[role] ?? role}` : ""}
            </span>
            <NavLink
              to="/staff/guia-planillero"
              className={({ isActive }) =>
                `inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold ${
                  isActive
                    ? "bg-gold text-navy"
                    : "border border-cream/30 text-cream/90 hover:bg-white/10"
                }`
              }
            >
              <span aria-hidden="true">📘</span>
              Guía
            </NavLink>
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              className="border-cream/40 bg-transparent text-cream hover:bg-white/15 hover:text-cream focus-visible:ring-cream focus-visible:ring-offset-navy"
            >
              Salir
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        {/* Al planillero le sirve más que a nadie abrirla desde un ícono. */}
        <InstalarApp className="mb-4" />
        <LimiteDeRuta>
          <Outlet />
        </LimiteDeRuta>
      </main>
    </div>
  );
}
