import { describe, expect, it } from "vitest";
import { destinoTrasLogin, panelInicial, puedeGestionar, puedePlanillar, puedeVerReportes } from "./roles";

describe("roles", () => {
  it("admin y organizador gestionan; el resto no", () => {
    expect(puedeGestionar("ADMIN")).toBe(true);
    expect(puedeGestionar("ORGANIZADOR")).toBe(true);
    for (const rol of ["PLANILLERO", "DELEGADO", "ESTADISTICAS", null] as const) {
      expect(puedeGestionar(rol)).toBe(false);
    }
  });

  it("planillan admin, organizador y planillero", () => {
    expect(puedePlanillar("PLANILLERO")).toBe(true);
    expect(puedePlanillar("ORGANIZADOR")).toBe(true);
    expect(puedePlanillar("DELEGADO")).toBe(false);
    expect(puedePlanillar("ESTADISTICAS")).toBe(false);
  });

  it("cada rol entra a su panel", () => {
    expect(panelInicial("ADMIN")).toBe("/admin/dashboard");
    expect(panelInicial("ORGANIZADOR")).toBe("/admin/dashboard");
    expect(panelInicial("PLANILLERO")).toBe("/staff/planilla");
    expect(panelInicial("DELEGADO")).toBe("/entrenador");
    expect(panelInicial("ESTADISTICAS")).toBe("/reportes/verificacion");
  });

  it("los reportes los ven la gestión y Estadísticas", () => {
    expect(puedeVerReportes("ESTADISTICAS")).toBe(true);
    expect(puedeVerReportes("ORGANIZADOR")).toBe(true);
    expect(puedeVerReportes("ADMIN")).toBe(true);
    expect(puedeVerReportes("PLANILLERO")).toBe(false);
    expect(puedeVerReportes("DELEGADO")).toBe(false);
  });

  it("solo la gestión vuelve a la página que pidió antes del login", () => {
    expect(destinoTrasLogin("ORGANIZADOR", "/admin/partidos")).toBe("/admin/partidos");
    expect(destinoTrasLogin("ADMIN", undefined)).toBe("/admin/dashboard");
    expect(destinoTrasLogin("PLANILLERO", "/admin/partidos")).toBe("/staff/planilla");
    expect(destinoTrasLogin("DELEGADO", "/admin/partidos")).toBe("/entrenador");
  });
});
