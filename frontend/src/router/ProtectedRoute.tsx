import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { LoadingState } from "../components/ui/LoadingState";
import { SinPermisoPage } from "../pages/admin/SinPermisoPage";

function Cargando() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-cream">
      <LoadingState label="Verificando sesión…" />
    </div>
  );
}

/** Requiere sesión (cualquier rol). Usado para el panel de planillero. */
export function StaffRoute() {
  const { isAuthenticated, initializing } = useAuth();
  const location = useLocation();
  if (initializing) return <Cargando />;
  if (!isAuthenticated) {
    return <Navigate to="/staff/login" replace state={{ from: location }} />;
  }
  return <Outlet />;
}

/** Requiere sesión con rol ADMIN. Los planilleros van a su planilla. */
export function AdminRoute() {
  const { isAuthenticated, isAdmin, initializing } = useAuth();
  const location = useLocation();
  if (initializing) return <Cargando />;
  if (!isAuthenticated) {
    return <Navigate to="/staff/login" replace state={{ from: location }} />;
  }
  if (!isAdmin) {
    // 403 explicativo en vez de un redirect silencioso, que parecía un enlace roto.
    return <SinPermisoPage />;
  }
  return <Outlet />;
}
