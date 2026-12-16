import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const m = vi.hoisted(() => ({
  get: vi.fn(),
  list: vi.fn(),
  jugadores: vi.fn(),
  inscripciones: vi.fn(),
  inscripcion: vi.fn(),
}));

vi.mock("../../api/partidosApi", () => ({ partidosApi: { get: m.get, list: m.list } }));
vi.mock("../../api/jugadoresApi", () => ({ jugadoresApi: { list: m.jugadores } }));
vi.mock("../../api/inscripcionesApi", () => ({
  inscripcionesApi: { list: m.inscripciones, get: m.inscripcion },
}));

import { PlanillaFisicaPage, PlanillasFisicasDelDiaPage } from "./PlanillaFisicaPage";

const eq = (id: number, nombre: string) => ({ id, nombre, color: "#123456", logo_url: null });
const partido = (id: number, extra: object = {}) => ({
  id,
  fecha: "2026-12-16",
  hora: "11:00",
  cancha: "Coliseo Principal",
  categoria: "CADETE_FEMENINO",
  grupo: "A",
  fase: "GRUPOS",
  estado: "PROGRAMADO",
  equipo_local_id: 1,
  equipo_visitante_id: 2,
  equipo_local: eq(1, "Corazonista"),
  equipo_visitante: eq(2, "Cuyabros"),
  arbitros: [{ id: 7, nombre: "Juan Árbitro" }],
  planilleros: [{ planillero_id: 3, nombre: "Mesa Uno", username: "m1", rol: "ANOTADOR" }],
  planillero_nombre: null,
  ...extra,
});

m.jugadores.mockImplementation(async ({ equipo_id }: { equipo_id: number }) =>
  equipo_id === 1
    ? [
        { id: 11, nombre: "Sofía Ríos", numero_camiseta: 9, equipo_id: 1 },
        { id: 12, nombre: "Ana Garcés", numero_camiseta: 2, equipo_id: 1 },
      ]
    : [{ id: 21, nombre: "Manuela Cruz", numero_camiseta: 5, equipo_id: 2 }],
);
m.inscripciones.mockResolvedValue([{ id: 40, equipo_id: 1 }]);
m.inscripcion.mockResolvedValue({
  id: 40,
  equipo_id: 1,
  personas: [
    { tipo: "JUGADOR", nombre: "Sofía Ríos" },
    { tipo: "ASISTENTE", nombre: "Camila Asistente" },
    { tipo: "ENTRENADOR", nombre: "Mateo Entrenador" },
  ],
});

const abrir = (ruta: string) =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/admin/partidos/:id/planilla-fisica" element={<PlanillaFisicaPage />} />
        <Route path="/admin/planillas-fisicas" element={<PlanillasFisicasDelDiaPage />} />
      </Routes>
    </MemoryRouter>,
  );

describe("Planilla física", () => {
  it("sale llena con lo que se sabe antes del partido y en blanco lo demás", async () => {
    m.get.mockResolvedValue(partido(5));
    abrir("/admin/partidos/5/planilla-fisica");

    expect(await screen.findByText("Planilla de Juego")).toBeInTheDocument();
    expect(screen.getByText("Corazonista")).toBeInTheDocument();
    expect(screen.getByText("Cuyabros")).toBeInTheDocument();
    expect(screen.getByText("CADETES")).toBeInTheDocument();
    expect(screen.getByText("FEMENINA")).toBeInTheDocument();
    expect(screen.getByText("16-12-2026")).toBeInTheDocument();
    // Jugadoras ordenadas por número, pero el número va en blanco (lo escribe la mesa).
    const nombres = screen.getAllByText(/Garcés|Ríos/).map((n) => n.textContent);
    expect(nombres).toEqual(["Ana Garcés", "Sofía Ríos"]);
    const fila = screen.getByText("Sofía Ríos").closest("tr")!;
    expect(fila.querySelector("td")!.textContent).toBe("");
    // Oficiales: entrenador primero, luego asistentes; nunca jugadores.
    expect(screen.getByText("Mateo Entrenador")).toBeInTheDocument();
    expect(screen.getByText("Camila Asistente")).toBeInTheDocument();
    // Árbitros y mesa.
    expect(screen.getByText("Juan Árbitro")).toBeInTheDocument();
    expect(screen.getByText("Mesa Uno")).toBeInTheDocument();
    // En grupos la exclusión es de 1' y hay 1 tiempo muerto por tiempo.
    expect(screen.getAllByText("1'").length).toBeGreaterThan(0);
    expect(screen.queryByText("2'")).not.toBeInTheDocument();
    expect(screen.getAllByText("1º t").length).toBe(2);
  });

  it("en la fase final la exclusión es de 2' y hay 3 tiempos muertos", async () => {
    m.get.mockResolvedValue(partido(6, { fase: "SEMIFINAL", grupo: "FINAL" }));
    abrir("/admin/partidos/6/planilla-fisica");
    expect(await screen.findByText("Planilla de Juego")).toBeInTheDocument();
    expect(screen.getAllByText("2'").length).toBeGreaterThan(0);
    expect(screen.queryByText("1º t")).not.toBeInTheDocument();
  });

  it("sin permiso para las inscripciones deja los oficiales para llenar a mano", async () => {
    m.get.mockResolvedValue(partido(7));
    m.inscripciones.mockRejectedValueOnce(new Error("403"));
    abrir("/admin/partidos/7/planilla-fisica");
    expect(await screen.findByText("Planilla de Juego")).toBeInTheDocument();
    expect(screen.queryByText("Mateo Entrenador")).not.toBeInTheDocument();
    expect(screen.getAllByText("Of. A").length).toBe(2);
  });

  it("las del día salen una por partido, en orden de hora", async () => {
    m.list.mockResolvedValue([
      partido(9, { hora: "15:00" }),
      partido(8, { hora: "09:00", equipo_local: eq(1, "Leones") }),
    ]);
    abrir("/admin/planillas-fisicas?fecha=2026-12-16");
    expect(await screen.findByText(/Imprimir \/ Guardar PDF \(2\)/)).toBeInTheDocument();
    expect(m.list).toHaveBeenCalledWith({ fecha: "2026-12-16", categoria: undefined });
    const numeros = screen.getAllByText(/Partido N\.º/).map((n) => n.textContent);
    expect(numeros).toEqual(["Partido N.º 8", "Partido N.º 9"]);
  });
});
