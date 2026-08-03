import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { PublicLayout } from "../layouts/PublicLayout";
import { AdminLayout } from "../layouts/AdminLayout";
import { ProtectedRoute } from "./ProtectedRoute";

import { HomePage } from "../pages/public/HomePage";
import { FixturePage } from "../pages/public/FixturePage";
import { EquiposPage } from "../pages/public/EquiposPage";
import { EstadisticasPage } from "../pages/public/EstadisticasPage";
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
import { GaleriaAdminPage } from "../pages/admin/GaleriaAdminPage";
import { ActividadesAdminPage } from "../pages/admin/ActividadesAdminPage";

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<HomePage />} />
          <Route path="fixture" element={<FixturePage />} />
          <Route path="equipos" element={<EquiposPage />} />
          <Route path="estadisticas" element={<EstadisticasPage />} />
          <Route path="agenda" element={<AgendaPage />} />
          <Route path="galeria" element={<GaleriaPage />} />
          <Route path="transmisiones" element={<TransmisionesPage />} />
          <Route path="partidos/:id" element={<PartidoDetallePage />} />
        </Route>

        <Route path="/admin/login" element={<LoginPage />} />

        <Route path="/admin" element={<ProtectedRoute />}>
          <Route element={<AdminLayout />}>
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="equipos" element={<EquiposAdminPage />} />
            <Route path="jugadores" element={<JugadoresAdminPage />} />
            <Route path="partidos" element={<PartidosAdminPage />} />
            <Route path="planilla" element={<PlanillaPage />} />
            <Route path="galeria" element={<GaleriaAdminPage />} />
            <Route path="agenda" element={<ActividadesAdminPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
