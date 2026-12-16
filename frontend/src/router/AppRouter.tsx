import { lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { PublicLayout } from "../layouts/PublicLayout";
import { AdminLayout } from "../layouts/AdminLayout";
import { StaffLayout } from "../layouts/StaffLayout";
import { EntrenadorLayout } from "../layouts/EntrenadorLayout";
import { ReportesLayout } from "../layouts/ReportesLayout";
import {
  AdminRoute,
  EntrenadorRoute,
  ReportesRoute,
  SesionRoute,
  SoloAdminRoute,
  StaffRoute,
} from "./ProtectedRoute";
import { LimiteDeRuta } from "../components/ui/ErrorBoundary";
import { ScrollArriba } from "./ScrollArriba";

import { HomePage } from "../pages/public/HomePage";
import { FixturePage } from "../pages/public/FixturePage";
import { EquiposPage } from "../pages/public/EquiposPage";
import { EstadisticasPage } from "../pages/public/EstadisticasPage";
import { GoleadoresPage } from "../pages/public/GoleadoresPage";
import { AgendaPage } from "../pages/public/AgendaPage";
import { GaleriaPage } from "../pages/public/GaleriaPage";
import { TransmisionesPage } from "../pages/public/TransmisionesPage";
import { PartidoDetallePage } from "../pages/public/PartidoDetallePage";
import { PrivacidadPage } from "../pages/public/PrivacidadPage";

// El login va eager: es la puerta de entrada del staff y un spinner ahí se
// vería como que la app no arrancó.
import { LoginPage } from "../pages/admin/LoginPage";

// El resto del panel se carga bajo demanda. Son ~3.900 líneas que ANTES
// viajaban en el mismo bundle que la portada: cada hincha que abría el fixture
// desde el celular en el coliseo se descargaba la planilla entera y el ABM de
// equipos sin usarlos nunca. Se parten en chunks aparte, que solo pide quien
// realmente entra al panel.
// Son exports con nombre, no default: de ahí el .then(...) en cada uno.
const DashboardPage = lazy(() =>
  import("../pages/admin/DashboardPage").then((m) => ({ default: m.DashboardPage })),
);
const EquiposAdminPage = lazy(() =>
  import("../pages/admin/EquiposAdminPage").then((m) => ({ default: m.EquiposAdminPage })),
);
const JugadoresAdminPage = lazy(() =>
  import("../pages/admin/JugadoresAdminPage").then((m) => ({
    default: m.JugadoresAdminPage,
  })),
);
const PartidosAdminPage = lazy(() =>
  import("../pages/admin/PartidosAdminPage").then((m) => ({
    default: m.PartidosAdminPage,
  })),
);
const PlanillaPage = lazy(() =>
  import("../pages/admin/PlanillaPage").then((m) => ({ default: m.PlanillaPage })),
);
const GuiaPlanilleroPage = lazy(() =>
  import("../pages/admin/GuiaPlanilleroPage").then((m) => ({
    default: m.GuiaPlanilleroPage,
  })),
);
const ImportarAdminPage = lazy(() =>
  import("../pages/admin/ImportarAdminPage").then((m) => ({
    default: m.ImportarAdminPage,
  })),
);
const TransmisionesAdminPage = lazy(() =>
  import("../pages/admin/TransmisionesAdminPage").then((m) => ({
    default: m.TransmisionesAdminPage,
  })),
);
const ArbitrosAdminPage = lazy(() => import("../pages/admin/ArbitrosAdminPage").then((m) => ({ default: m.ArbitrosAdminPage })));
const GaleriaAdminPage = lazy(() =>
  import("../pages/admin/GaleriaAdminPage").then((m) => ({ default: m.GaleriaAdminPage })),
);
const ActividadesAdminPage = lazy(() =>
  import("../pages/admin/ActividadesAdminPage").then((m) => ({
    default: m.ActividadesAdminPage,
  })),
);
const PlanillerosAdminPage = lazy(() =>
  import("../pages/admin/PlanillerosAdminPage").then((m) => ({
    default: m.PlanillerosAdminPage,
  })),
);
const CuentasAdminPage = lazy(() =>
  import("../pages/admin/CuentasAdminPage").then((m) => ({
    default: m.CuentasAdminPage,
  })),
);
const DatosTorneoPage = lazy(() => import("../pages/admin/DatosTorneoPage").then((m) => ({ default: m.DatosTorneoPage })));
const CuentaPendientePage = lazy(() =>
  import("../pages/admin/CuentaPendientePage").then((m) => ({
    default: m.CuentaPendientePage,
  })),
);
// Reportes (Estadísticas y gestión): Excel del torneo y actas en PDF.
const ReportesPage = lazy(() =>
  import("../pages/reportes/ReportesPage").then((m) => ({ default: m.ReportesPage })),
);
const VerificacionPage = lazy(() =>
  import("../pages/reportes/VerificacionPage").then((m) => ({ default: m.VerificacionPage })),
);
const PlanillaFisicaPage = lazy(() =>
  import("../pages/admin/PlanillaFisicaPage").then((m) => ({ default: m.PlanillaFisicaPage })),
);
const PlanillasFisicasDelDiaPage = lazy(() =>
  import("../pages/admin/PlanillaFisicaPage").then((m) => ({
    default: m.PlanillasFisicasDelDiaPage,
  })),
);
const ActasDelDiaPage = lazy(() =>
  import("../pages/reportes/ActasDelDiaPage").then((m) => ({ default: m.ActasDelDiaPage })),
);
const InscripcionRevisionPage = lazy(() =>
  import("../pages/admin/InscripcionRevisionPage").then((m) => ({
    default: m.InscripcionRevisionPage,
  })),
);
const LlenarInscripcionPage = lazy(() =>
  import("../pages/admin/InscripcionRevisionPage").then((m) => ({
    default: m.LlenarInscripcionPage,
  })),
);
const FixtureAdminPage = lazy(() =>
  import("../pages/admin/FixtureAdminPage").then((m) => ({ default: m.FixtureAdminPage })),
);
const GuiaOrganizadorPage = lazy(() =>
  import("../pages/admin/GuiaOrganizadorPage").then((m) => ({ default: m.GuiaOrganizadorPage })),
);
const GuiaEntrenadorPage = lazy(() =>
  import("../pages/public/GuiaEntrenadorPage").then((m) => ({ default: m.GuiaEntrenadorPage })),
);
const InscripcionesAdminPage = lazy(() =>
  import("../pages/admin/InscripcionesAdminPage").then((m) => ({
    default: m.InscripcionesAdminPage,
  })),
);
// Lo del entrenador también va aparte: es mucho formulario que el hincha no usa.
const InscripcionPage = lazy(() =>
  import("../pages/public/InscripcionPage").then((m) => ({ default: m.InscripcionPage })),
);
const MisEquiposPage = lazy(() =>
  import("../pages/entrenador/MisEquiposPage").then((m) => ({ default: m.MisEquiposPage })),
);
const InscripcionEquipoPage = lazy(() =>
  import("../pages/entrenador/InscripcionEquipoPage").then((m) => ({
    default: m.InscripcionEquipoPage,
  })),
);
const ActaImprimiblePage = lazy(() =>
  import("../pages/admin/ActaImprimiblePage").then((m) => ({
    default: m.ActaImprimiblePage,
  })),
);

export function AppRouter() {
  return (
    <BrowserRouter>
      <ScrollArriba />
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
          <Route path="inscripcion" element={<InscripcionPage />} />
          <Route path="guia-entrenador" element={<GuiaEntrenadorPage />} />
          <Route path="privacidad" element={<PrivacidadPage />} />
        </Route>

        {/* Acceso staff (login único, redirección por rol) */}
        <Route path="/staff/login" element={<LoginPage />} />
        {/* Alias retrocompatible */}
        <Route path="/admin/login" element={<Navigate to="/staff/login" replace />} />

        {/* Panel del planillero (admin, organizador y planillero) */}
        <Route path="/staff" element={<StaffRoute />}>
          <Route element={<StaffLayout />}>
            <Route index element={<Navigate to="/staff/planilla" replace />} />
            <Route path="planilla" element={<PlanillaPage />} />
            <Route path="guia-planillero" element={<GuiaPlanilleroPage />} />
          </Route>
        </Route>

        {/* Panel del entrenador: inscribe sus equipos. */}
        <Route path="/entrenador" element={<EntrenadorRoute />}>
          <Route element={<EntrenadorLayout />}>
            <Route index element={<MisEquiposPage />} />
            <Route path="equipos/:id" element={<InscripcionEquipoPage />} />
          </Route>
        </Route>

        {/* Reportes de Estadísticas (la gestión también puede entrar). Las
            actas van fuera del layout: su cabecera no debe salir en el papel. */}
        <Route path="/reportes" element={<ReportesRoute />}>
          <Route
            path="partidos/:id/acta"
            element={
              <LimiteDeRuta>
                <ActaImprimiblePage volverA="/reportes" />
              </LimiteDeRuta>
            }
          />
          <Route
            path="actas"
            element={
              <LimiteDeRuta>
                <ActasDelDiaPage volverA="/reportes" />
              </LimiteDeRuta>
            }
          />
          <Route
            path="partidos/:id/planilla-fisica"
            element={
              <LimiteDeRuta>
                <PlanillaFisicaPage volverA="/reportes" />
              </LimiteDeRuta>
            }
          />
          <Route
            path="planillas-fisicas"
            element={
              <LimiteDeRuta>
                <PlanillasFisicasDelDiaPage volverA="/reportes" />
              </LimiteDeRuta>
            }
          />
          <Route element={<ReportesLayout />}>
            <Route index element={<ReportesPage base="/reportes" />} />
            {/* Estadísticas verifica las actas contra la planilla física y
                corrige las que reabre, en la misma planilla de la mesa. */}
            <Route path="verificacion" element={<VerificacionPage base="/reportes" />} />
            <Route path="planilla" element={<PlanillaPage />} />
            <Route path="guia-planillero" element={<GuiaPlanilleroPage />} />
          </Route>
        </Route>

        {/* Respaldo para una cuenta sin panel propio: redirige a su panel. */}
        <Route path="/cuenta" element={<SesionRoute />}>
          <Route
            index
            element={
              <LimiteDeRuta>
                <CuentaPendientePage />
              </LimiteDeRuta>
            }
          />
        </Route>

        {/* Panel de gestión (ADMIN y ORGANIZADOR) */}
        <Route path="/admin" element={<AdminRoute />}>
          {/* El acta imprimible va FUERA de AdminLayout: su cabecera y su
              navegación no tienen por qué salir en el papel. Lleva su propio
              LimiteDeRuta porque el de los layouts es el que aporta el
              Suspense que necesita esta página al cargarse como chunk. */}
          <Route
            path="partidos/:id/acta"
            element={
              <LimiteDeRuta>
                <ActaImprimiblePage />
              </LimiteDeRuta>
            }
          />
          <Route
            path="actas"
            element={
              <LimiteDeRuta>
                <ActasDelDiaPage volverA="/admin/reportes" />
              </LimiteDeRuta>
            }
          />
          <Route
            path="partidos/:id/planilla-fisica"
            element={
              <LimiteDeRuta>
                <PlanillaFisicaPage volverA="/admin/partidos" />
              </LimiteDeRuta>
            }
          />
          <Route
            path="planillas-fisicas"
            element={
              <LimiteDeRuta>
                <PlanillasFisicasDelDiaPage volverA="/admin/partidos" />
              </LimiteDeRuta>
            }
          />
          <Route element={<AdminLayout />}>
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="equipos" element={<EquiposAdminPage />} />
            <Route path="jugadores" element={<JugadoresAdminPage />} />
            <Route path="importar" element={<ImportarAdminPage />} />
            <Route path="partidos" element={<PartidosAdminPage />} />
            <Route path="fixture" element={<FixtureAdminPage />} />
            <Route path="planilla" element={<PlanillaPage />} />
            <Route path="transmisiones" element={<TransmisionesAdminPage />} />
            <Route path="arbitros" element={<ArbitrosAdminPage />} />
            <Route path="galeria" element={<GaleriaAdminPage />} />
            <Route path="agenda" element={<ActividadesAdminPage />} />
            <Route path="inscripciones" element={<InscripcionesAdminPage />} />
            <Route path="inscripciones/:id" element={<InscripcionRevisionPage />} />
            <Route path="inscripciones/:id/llenar" element={<LlenarInscripcionPage />} />
            <Route path="reportes" element={<ReportesPage base="/admin" />} />
            <Route path="verificacion" element={<VerificacionPage base="/admin" />} />
            {/* Manejar cuentas: solo ADMIN, no el organizador. */}
            <Route element={<SoloAdminRoute />}>
              <Route path="planilleros" element={<PlanillerosAdminPage />} />
              <Route path="cuentas" element={<CuentasAdminPage />} />
              <Route path="datos" element={<DatosTorneoPage />} />
            </Route>
            {/* La guía también vive acá para que el admin no salga de su panel. */}
            <Route path="guia-planillero" element={<GuiaPlanilleroPage />} />
            <Route path="guia-organizador" element={<GuiaOrganizadorPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
