/**
 * Cómo se ve el sitio público antes de cargar el torneo (producción recién
 * creada): mensajes de «pronto», no de «no coincide con los filtros».
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../api/partidosApi", () => ({
  partidosApi: { list: vi.fn(async () => []) },
}));
vi.mock("../../api/equiposApi", () => ({
  equiposApi: { list: vi.fn(async () => []) },
}));
vi.mock("../../api/estadisticasApi", () => ({
  estadisticasApi: { posiciones: vi.fn(async () => []) },
}));

import { FixturePage } from "./FixturePage";
import { EstadisticasPage } from "./EstadisticasPage";

const enRouter = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe("Sitio con el torneo vacío", () => {
  it("Fixture sin partidos ni filtros anuncia que viene pronto", async () => {
    const user = userEvent.setup();
    enRouter(<FixturePage />);
    expect(await screen.findByText("Pronto, el fixture")).toBeInTheDocument();
    expect(screen.queryByText(/coincidan con los filtros/)).not.toBeInTheDocument();

    // Con un filtro puesto sí corresponde el mensaje de filtros.
    await user.click(screen.getByRole("button", { name: "Programado" }));
    expect(await screen.findByText(/coincidan con los filtros/)).toBeInTheDocument();
  });

  it("Estadísticas sin equipos muestra un solo aviso, no un bloque vacío por categoría", async () => {
    enRouter(<EstadisticasPage />);
    expect(await screen.findByText("Pronto, las posiciones")).toBeInTheDocument();
    expect(screen.queryByText("Sin equipos inscritos")).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Ir a categoría" })).not.toBeInTheDocument();
  });
});
