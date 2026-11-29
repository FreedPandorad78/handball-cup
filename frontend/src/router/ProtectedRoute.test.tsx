import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Rol } from "../api/authApi";
import { puedeGestionar } from "../lib/roles";

const sesion = vi.hoisted(() => ({ role: null as Rol | null }));

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({
    username: "alguien",
    role: sesion.role,
    isAuthenticated: sesion.role !== null,
    isAdmin: sesion.role === "ADMIN",
    puedeGestionar: puedeGestionar(sesion.role),
    initializing: false,
  }),
}));

import {
  AdminRoute,
  EntrenadorRoute,
  ReportesRoute,
  SesionRoute,
  SoloAdminRoute,
  StaffRoute,
} from "./ProtectedRoute";

function app(ruta: string) {
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/staff/login" element={<p>LOGIN</p>} />
        <Route path="/staff" element={<StaffRoute />}>
          <Route path="planilla" element={<p>PLANILLA</p>} />
        </Route>
        <Route path="/admin" element={<AdminRoute />}>
          <Route path="partidos" element={<p>PARTIDOS</p>} />
          <Route element={<SoloAdminRoute />}>
            <Route path="cuentas" element={<p>CUENTAS</p>} />
          </Route>
        </Route>
        <Route path="/cuenta" element={<SesionRoute />}>
          <Route index element={<p>CUENTA</p>} />
        </Route>
        <Route path="/reportes" element={<ReportesRoute />}>
          <Route index element={<p>REPORTES</p>} />
        </Route>
        <Route path="/entrenador" element={<EntrenadorRoute />}>
          <Route index element={<p>MIS EQUIPOS</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

const SIN_PERMISO = "Sección sin acceso";

beforeEach(() => {
  sesion.role = null;
});

describe("rutas protegidas por rol", () => {
  it("sin sesión manda al login", () => {
    app("/admin/partidos");
    expect(screen.getByText("LOGIN")).toBeInTheDocument();
  });

  it("el organizador entra a la gestión", () => {
    sesion.role = "ORGANIZADOR";
    app("/admin/partidos");
    expect(screen.getByText("PARTIDOS")).toBeInTheDocument();
  });

  it("el organizador no entra a cuentas", () => {
    sesion.role = "ORGANIZADOR";
    app("/admin/cuentas");
    expect(screen.getByText(SIN_PERMISO)).toBeInTheDocument();
  });

  it("el organizador entra a la planilla", () => {
    sesion.role = "ORGANIZADOR";
    app("/staff/planilla");
    expect(screen.getByText("PLANILLA")).toBeInTheDocument();
  });

  it("el admin entra a cuentas", () => {
    sesion.role = "ADMIN";
    app("/admin/cuentas");
    expect(screen.getByText("CUENTAS")).toBeInTheDocument();
  });

  it("el planillero no entra a la gestión", () => {
    sesion.role = "PLANILLERO";
    app("/admin/partidos");
    expect(screen.getByText(SIN_PERMISO)).toBeInTheDocument();
  });

  it.each(["DELEGADO", "ESTADISTICAS"] as const)(
    "%s no entra a la planilla ni a la gestión, sí a su inicio",
    (rol) => {
      sesion.role = rol;
      const { unmount } = app("/staff/planilla");
      expect(screen.getByText(SIN_PERMISO)).toBeInTheDocument();
      unmount();
      const otra = app("/admin/partidos");
      expect(screen.getByText(SIN_PERMISO)).toBeInTheDocument();
      otra.unmount();
      app("/cuenta");
      expect(screen.getByText("CUENTA")).toBeInTheDocument();
    },
  );

  it("a los reportes entran Estadísticas y la gestión, no el resto", () => {
    for (const rol of ["ESTADISTICAS", "ORGANIZADOR", "ADMIN"] as const) {
      sesion.role = rol;
      const vista = app("/reportes");
      expect(screen.getByText("REPORTES")).toBeInTheDocument();
      vista.unmount();
    }
    for (const rol of ["PLANILLERO", "DELEGADO"] as const) {
      sesion.role = rol;
      const vista = app("/reportes");
      expect(screen.getByText(SIN_PERMISO)).toBeInTheDocument();
      vista.unmount();
    }
  });

  it("solo el entrenador entra a su panel", () => {
    sesion.role = "DELEGADO";
    const { unmount } = app("/entrenador");
    expect(screen.getByText("MIS EQUIPOS")).toBeInTheDocument();
    unmount();
    for (const rol of ["ORGANIZADOR", "PLANILLERO", "ESTADISTICAS"] as const) {
      sesion.role = rol;
      const vista = app("/entrenador");
      expect(screen.getByText(SIN_PERMISO)).toBeInTheDocument();
      vista.unmount();
    }
  });

  // Matriz completa (revisión de roles 2026-11-27): cada rol × cada panel.
  // Espeja la del backend (backend/tests/test_matriz_permisos.py).
  const PANELES: [string, string, Rol[]][] = [
    ["/admin/partidos", "PARTIDOS", ["ADMIN", "ORGANIZADOR"]],
    ["/admin/cuentas", "CUENTAS", ["ADMIN"]],
    ["/staff/planilla", "PLANILLA", ["ADMIN", "ORGANIZADOR", "PLANILLERO"]],
    ["/reportes", "REPORTES", ["ADMIN", "ORGANIZADOR", "ESTADISTICAS"]],
    ["/entrenador", "MIS EQUIPOS", ["DELEGADO"]],
  ];
  const TODOS: Rol[] = ["ADMIN", "ORGANIZADOR", "PLANILLERO", "DELEGADO", "ESTADISTICAS"];

  for (const [ruta, texto, permitidos] of PANELES) {
    for (const rol of TODOS) {
      const puede = permitidos.includes(rol);
      it(`${rol} ${puede ? "entra" : "no entra"} a ${ruta}`, () => {
        sesion.role = rol;
        app(ruta);
        if (puede) expect(screen.getByText(texto)).toBeInTheDocument();
        else {
          expect(screen.queryByText(texto)).not.toBeInTheDocument();
          expect(screen.getByText(SIN_PERMISO)).toBeInTheDocument();
        }
      });
    }
    it(`sin sesión ${ruta} pide entrar`, () => {
      sesion.role = null;
      app(ruta);
      expect(screen.getByText("LOGIN")).toBeInTheDocument();
    });
  }
});

