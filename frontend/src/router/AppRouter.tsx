import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { PublicLayout } from "../layouts/PublicLayout";
import { AdminLayout } from "../layouts/AdminLayout";
import { StaffLayout } from "../layouts/StaffLayout";
import { AdminRoute, StaffRoute } from "./ProtectedRoute";

import { HomePage } from "../pages/public/HomePage";
import { FixturePage } from "../pages/public/FixturePage";
import { EquiposPage } from "../pages/public/EquiposPage";
import { EstadisticasPage } from "../pages/public/EstadisticasPage";
import { GoleadoresPage } from "../pages/public/GoleadoresPage";
import { AgendaPage } from "../pages/public/AgendaPage";
import { GaleriaPage } from "../pages/public/GaleriaPage";
import { TransmisionesPage } from "../pages/public/TransmisionesPage";
import { PartidoDetallePage } from "../pages/public/PartidoDetallePage";

import { LoginPage } from "../pages/admin/LoginPage";
import { DashboardPage } from "../pages/admin/DashboardPage";
import { EquiposAdminPage } from "../pages/admin/EquiposAdminPage";
import { JugadoresAdminPage } from "../pages/admin/JugadoresAdminPage";
import { PartidosAdminPage } from "../pages/admin/PartidosAdminPage";
import { PlanillaPage } from "../pages/admin/PlanillaPage";
import { GuiaPlanilleroPage } from "../pages/admin/GuiaPlanilleroPage";
import { GaleriaAdminPage } from "../pages/admin/GaleriaAdminPage";
import { ActividadesAdminPage } from "../pages/admin/ActividadesAdminPage";
import { PlanillerosAdminPage } from "../pages/admin/PlanillerosAdminPage";

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<HomePage />} />
          <Route path="fixture" element={<FixturePage />} />
          <Route path="equipos" element={<EquiposPage />} />
          <Route path="estadisticas" element={<EstadisticasPage />} />
          <Route path="goleadores" element={<GoleadoresPage />} />
          <Route path="agenda" element={<AgendaPage />} />
          <Route path="galeria" element={<GaleriaPage />} />
          <Route path="transmisiones" element={<TransmisionesPage />} />
          <Route path="partidos/:id" element={<PartidoDetallePage />} />
        </Route>

        {/* Acceso staff (login único, redirección por rol) */}
        <Route path="/staff/login" element={<LoginPage />} />
        {/* Alias retrocompatible */}
        <Route path="/admin/login" element={<Navigate to="/staff/login" replace />} />

        {/* Panel del planillero (cualquier rol autenticado) */}
        <Route path="/staff" element={<StaffRoute />}>
          <Route element={<StaffLayout />}>
            <Route index element={<Navigate to="/staff/planilla" replace />} />
            <Route path="planilla" element={<PlanillaPage />} />
            <Route path="guia-planillero" element={<GuiaPlanilleroPage />} />
          </Route>
        </Route>

        {/* Panel admin (solo rol ADMIN) */}
        <Route path="/admin" element={<AdminRoute />}>
          <Route element={<AdminLayout />}>
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="equipos" element={<EquiposAdminPage />} />
            <Route path="jugadores" element={<JugadoresAdminPage />} />
            <Route path="partidos" element={<PartidosAdminPage />} />
            <Route path="planilla" element={<PlanillaPage />} />
            <Route path="galeria" element={<GaleriaAdminPage />} />
            <Route path="agenda" element={<ActividadesAdminPage />} />
            <Route path="planilleros" element={<PlanillerosAdminPage />} />
            {/* La guía también vive acá para que el admin no salga de su panel. */}
            <Route path="guia-planillero" element={<GuiaPlanilleroPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
