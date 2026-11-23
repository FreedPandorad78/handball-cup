import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const sesion = vi.hoisted(() => ({ isAdmin: true }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: () => sesion }));

import { GuiaOrganizadorPage } from "./GuiaOrganizadorPage";

const pagina = () =>
  render(
    <MemoryRouter>
      <GuiaOrganizadorPage />
    </MemoryRouter>,
  );

describe("GuiaOrganizadorPage", () => {
  it("recorre el torneo en orden y enlaza las otras guías", () => {
    sesion.isAdmin = true;
    pagina();
    const etapas = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(etapas.slice(0, 5)).toEqual([
      "Abrir las inscripciones",
      "Revisar y aprobar",
      "Grupos y fixture",
      "Partidos y planilla",
      "Reportes",
    ]);
    expect(screen.getByRole("link", { name: /Guía del planillero/ })).toHaveAttribute("href", "/admin/guia-planillero");
    expect(screen.getByRole("link", { name: /Guía para entrenadores/ })).toHaveAttribute("href", "/guia-entrenador");
  });

  it("al organizador no le promete lo que solo hace el administrador", () => {
    sesion.isAdmin = false;
    pagina();
    expect(screen.getByText(/Pídele al administrador que la reabra/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Planilleros" })).not.toBeInTheDocument();
  });
});
