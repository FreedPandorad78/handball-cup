import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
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

  it("con el filtro «Fase final» también sale el dibujo de la llave", async () => {
    m.list.mockResolvedValue([
      partido(3, "INFANTIL_MASCULINO", "FINALIZADO", "Coliseo Principal", "Leones"),
      { ...partido(4, "INFANTIL_MASCULINO", "PROGRAMADO", "Coliseo Principal", "Corazonista A"), grupo: "FF", fase: "SEMIFINAL" },
    ]);
    render(<MemoryRouter><FixturePage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: "Fase final" }));
    expect(screen.getByRole("region", { name: "Llave de la fase final" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Grupo A" }));
    expect(screen.queryByRole("region", { name: "Llave de la fase final" })).not.toBeInTheDocument();
  });
});

describe("FixturePage · Próximos partidos", () => {
  afterEach(() => vi.useRealTimers());
  const prog = (id: number, fecha: string, hora: string, cancha: string, local: string, categoria = "CADETE_FEMENINO") => ({
    ...partido(id, categoria, "PROGRAMADO", cancha, local), fecha, hora,
  });

  it("arriba muestra los programados del próximo día de juego, por hora y de todas las categorías", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 18, 21, 0));
    m.list.mockResolvedValue([
      partido(1, "INFANTIL_FEMENINO", "FINALIZADO", "Coliseo Principal", "Jugado"),
      prog(2, "2026-12-17", "09:00", "Coliseo Principal", "Atrasado"),
      prog(3, "2026-12-19", "11:00", "Coliseo Principal", "Bogotá"),
      prog(4, "2026-12-19", "09:00", "Coliseo Principal", "Corazonista", "INFANTIL_FEMENINO"),
      prog(5, "2026-12-19", "09:00", "Coliseo Alterno", "Dynamo", "INFANTIL_FEMENINO"),
      prog(6, "2026-12-20", "09:00", "Coliseo Principal", "Otro día"),
    ]);
    render(<MemoryRouter><FixturePage /></MemoryRouter>);
    const bloque = (await screen.findByRole("heading", { name: "Próximos partidos" })).closest("section")!;
    expect(within(bloque).getByText(/19 de diciembre/)).toBeInTheDocument();
    const nombres = within(bloque).getAllByText(/^(Jugado|Atrasado|Bogotá|Corazonista|Dynamo|Otro día)$/).map((n) => n.textContent);
    expect(nombres).toEqual(["Dynamo", "Corazonista", "Bogotá"]);
    // Va antes de las categorías.
    const secciones = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(secciones.indexOf("Próximos partidos")).toBeLessThan(secciones.indexOf("Cadete Femenino"));
  });

  it("con filtro de estado no aparece (la lista ya es esa)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 18, 21, 0));
    m.list.mockResolvedValue([prog(3, "2026-12-19", "11:00", "Coliseo Principal", "Bogotá")]);
    render(<MemoryRouter><FixturePage /></MemoryRouter>);
    expect(await screen.findByRole("heading", { name: "Próximos partidos" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Programado" }));
    expect(await screen.findByText("Bogotá")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Próximos partidos" })).not.toBeInTheDocument();
  });
});
