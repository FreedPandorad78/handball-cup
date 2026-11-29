import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { LoadingState } from "../components/ui/LoadingState";
import { SinPermisoPage } from "../pages/admin/SinPermisoPage";
import { puedePlanillar, puedeVerReportes } from "../lib/roles";

function Cargando() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-cream">
      <LoadingState label="Verificando sesión…" />
    </div>
  );
}

/**
 * Exige sesión y que `permitido` sea true. Sin sesión manda al login (y vuelve
 * después); con sesión pero sin permiso muestra un 403 explicativo en vez de
 * un redirect silencioso, que parecía un enlace roto.
 */
function RutaProtegida({ permitido }: { permitido: boolean }) {
  const { isAuthenticated, initializing } = useAuth();
  const location = useLocation();
  if (initializing) return <Cargando />;
  if (!isAuthenticated) {
    return <Navigate to="/staff/login" replace state={{ from: location }} />;
  }
  if (!permitido) return <SinPermisoPage />;
  return <Outlet />;
}

/** Panel de la planilla: admin, organizador y planillero. */
export function StaffRoute() {
  const { role } = useAuth();
  return <RutaProtegida permitido={puedePlanillar(role)} />;
}

/** Panel de gestión del torneo: admin y organizador. */
export function AdminRoute() {
  const { puedeGestionar } = useAuth();
  return <RutaProtegida permitido={puedeGestionar} />;
}

/** Dentro del panel, lo exclusivo del admin: manejar cuentas y planilleros. */
export function SoloAdminRoute() {
  const { isAdmin } = useAuth();
  return <RutaProtegida permitido={isAdmin} />;
}

/** Cualquier sesión. Para las cuentas que todavía no tienen panel propio. */
export function SesionRoute() {
  return <RutaProtegida permitido />;
}

/** Reportes: la gestión y la persona de Estadísticas. */
export function ReportesRoute() {
  const { role } = useAuth();
  return <RutaProtegida permitido={puedeVerReportes(role)} />;
}

/** Panel del entrenador: inscribe y sigue sus equipos. */
export function EntrenadorRoute() {
  const { role } = useAuth();
  return <RutaProtegida permitido={role === "DELEGADO"} />;
}
