import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("../../api/partidosApi", () => ({ partidosApi: { list: m.list } }));

import { FixturePage } from "./FixturePage";

const eq = (id: number, nombre: string) => ({ id, nombre, color: "#123456", logo_url: null });
const partido = (id: number, categoria: string, estado: string, cancha: string, local: string) => ({
  id, fecha: "2026-12-17", hora: "10:40", cancha, categoria, grupo: "A", fase: "GRUPOS", estado,
  equipo_local_id: id * 10, equipo_visitante_id: id * 10 + 1,
  equipo_local: eq(id * 10, local), equipo_visitante: eq(id * 10 + 1, `Rival ${id}`),
  marcador_visible: estado !== "PROGRAMADO", goles_local: 3, goles_visitante: 2, mvp: null,
});

describe("FixturePage · En vivo ahora", () => {
  it("junta arriba los partidos en juego de todas las categorías", async () => {
    m.list.mockResolvedValue([
      partido(1, "CADETE_MASCULINO", "EN_CURSO", "Coliseo Alterno", "Omega"),
      partido(2, "INFANTIL_FEMENINO", "EN_CURSO", "Coliseo Principal", "Dynamo"),
      partido(3, "INFANTIL_FEMENINO", "PROGRAMADO", "Coliseo Principal", "Leones"),
    ]);
    render(<MemoryRouter><FixturePage /></MemoryRouter>);
    const bloque = (await screen.findByRole("heading", { name: /En vivo ahora/ })).closest("section")!;
    const nombres = within(bloque).getAllByText(/Omega|Dynamo|Leones/).map((n) => n.textContent);
    // Los dos en juego, ordenados por cancha; el programado no.
    expect(nombres).toEqual(["Omega", "Dynamo"]);
  });

  it("sin partidos en juego no aparece", async () => {
    m.list.mockResolvedValue([partido(3, "INFANTIL_FEMENINO", "PROGRAMADO", "Coliseo Principal", "Leones")]);
    render(<MemoryRouter><FixturePage /></MemoryRouter>);
    expect(await screen.findByText("Leones")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /En vivo ahora/ })).not.toBeInTheDocument();
  });
});
