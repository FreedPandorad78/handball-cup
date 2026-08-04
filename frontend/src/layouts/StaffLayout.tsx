import { Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { Button } from "../components/ui/Button";

const LOGO = "https://plotcom.com/mhc2023/appmhc/logoTrans.png";

/** Layout mínimo para el planillero: solo su panel de planilla. */
export function StaffLayout() {
  const { username, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/staff/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <header className="sticky top-0 z-30 bg-navy text-cream">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-2">
            <img src={LOGO} alt="MHC" className="h-8 w-auto" />
            <span className="heading text-lg leading-none">Planilla</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-cream/70 sm:inline">
              {username} · Planillero
            </span>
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
        <Outlet />
      </main>
    </div>
  );
}
