import { Navigate, useNavigate } from "react-router-dom";
import type { Rol } from "../../api/authApi";
import { useAuth } from "../../hooks/useAuth";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { LOGO_MHC } from "../../lib/marca";
import { panelInicial, ROL_LABEL } from "../../lib/roles";

// Mensaje para un rol nuevo mientras se construye su panel (hoy ninguno: cada
// rol tiene el suyo y `panelInicial` lo manda allá).
const MENSAJE: Partial<Record<Rol, string>> = {};

/**
 * Inicio de respaldo para una cuenta sin panel propio. Hoy todos los roles
 * tienen panel, así que solo redirige; queda por si se agrega un rol nuevo.
 */
export function CuentaPendientePage() {
  const { username, role, logout } = useAuth();
  const navigate = useNavigate();

  // Quien sí tiene panel no se queda acá (p. ej. un enlace viejo).
  const destino = panelInicial(role);
  if (destino !== "/cuenta") return <Navigate to={destino} replace />;

  const salir = () => {
    logout();
    navigate("/staff/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-navy px-4">
      <Card className="w-full max-w-md p-6 text-center sm:p-8">
        <img src={LOGO_MHC} alt="Medellín Handball Cup" className="mx-auto h-16 w-auto" />
        <h1 className="heading mt-4 text-3xl text-navy">Hola, {username}</h1>
        <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-gold-dark">
          {role ? ROL_LABEL[role] : ""}
        </p>
        <p className="mt-4 text-sm text-navy/70">
          {(role && MENSAJE[role]) ?? "Tu panel estará disponible muy pronto."}
        </p>
        <Button variant="outline" className="mt-6" onClick={salir}>
          Cerrar sesión
        </Button>
      </Card>
    </div>
  );
}
