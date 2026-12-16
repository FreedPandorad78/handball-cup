import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { Partido } from "../../api/types";

const api = vi.hoisted(() => ({
  partidos: [] as Partido[],
  descargar: vi.fn(),
  acta: vi.fn(),
}));

vi.mock("../../api/reportesApi", () => ({ reportesApi: { descargarTorneo: api.descargar } }));
vi.mock("../../api/partidosApi", () => ({
  partidosApi: {
    list: vi.fn(async (f: { fecha?: string } = {}) => api.partidos.filter((p) => !f.fecha || p.fecha === f.fecha)),
    acta: api.acta,
  },
}));
vi.mock("../../api/jugadoresApi", () => ({
  jugadoresApi: {
    list: vi.fn(async ({ equipo_id }: { equipo_id: number }) => [
      { id: equipo_id * 10, nombre: `Jugador Del ${equipo_id}`, numero_camiseta: 7, foto_url: null, equipo_id },
    ]),
  },
}));

import { ReportesPage, diaInicial } from "./ReportesPage";
import { ActasDelDiaPage } from "./ActasDelDiaPage";

const equipo = (id: number, nombre: string) => ({
  id,
  nombre,
  logo_url: null,
  categoria: "CADETE_MASCULINO" as const,
  grupo: "A",
  anio_edicion: null,
  color: "#000",
  created_at: null,
  updated_at: null,
});

const partido = (over: Partial<Partido>): Partido =>
  ({
    id: 1,
    equipo_local_id: 1,
    equipo_visitante_id: 2,
    equipo_local: equipo(1, "Halcones"),
    equipo_visitante: equipo(2, "Águilas"),
    fecha: "2026-12-16",
    hora: "09:00",
    cancha: "Central",
    estado: "FINALIZADO",
    goles_local: 21,
    goles_visitante: 18,
    marcador_visible: true,
    goles_local_t1: 10,
    goles_visitante_t1: 9,
    categoria: "CADETE_MASCULINO",
    grupo: "A",
    fase: "GRUPOS",
    duracion_tiempo: 25,
    tiempo_actual: null,
    etapa: "FINALIZADO",
    minuto_maximo: 50,
    planillero_nombre: null,
    planilleros: [],
    observaciones: null,
    arbitros: [],
    created_at: null,
    updated_at: null,
    ...over,
  }) as Partido;

function Donde() {
  const l = useLocation();
  return <p>EN {l.pathname + l.search}</p>;
}

beforeEach(() => {
  api.partidos = [
    partido({ id: 1 }),
    partido({ id: 2, hora: "11:00", equipo_local: equipo(3, "Leones"), equipo_local_id: 3 }),
    partido({ id: 3, fecha: "2026-12-17", categoria: "INFANTIL_FEMENINO" }),
  ];
  api.descargar.mockReset();
  api.acta.mockReset();
  api.acta.mockImplementation(async (id: number) => ({
    partido: api.partidos.find((p) => p.id === id),
    eventos: [],
    tiempos_muertos: [],
  }));
});

describe("ReportesPage", () => {
  function app() {
    return render(
      <MemoryRouter initialEntries={["/reportes"]}>
        <Routes>
          <Route path="/reportes" element={<ReportesPage base="/reportes" />} />
          <Route path="/reportes/*" element={<Donde />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it("descarga el Excel de la categoría elegida", async () => {
    api.descargar.mockResolvedValue(undefined);
    const user = userEvent.setup();
    app();
    // El selector de la tarjeta del Excel (la de las actas tiene el suyo).
    const excel = (await screen.findByRole("heading", { name: "Excel del torneo" })).closest("div")!.parentElement!;
    const categoria = within(excel).getByLabelText("Categoría");
    await user.selectOptions(categoria, "INFANTIL_FEMENINO");
    await user.click(screen.getByRole("button", { name: /Descargar Excel/ }));
    await waitFor(() => expect(api.descargar).toHaveBeenCalledWith("INFANTIL_FEMENINO"));
    expect(await screen.findByText(/Búscalo en las descargas/)).toBeInTheDocument();
  });

  it("si falla la descarga lo dice", async () => {
    api.descargar.mockRejectedValue(new Error("Sin conexión"));
    const user = userEvent.setup();
    app();
    await user.click(await screen.findByRole("button", { name: /Descargar Excel/ }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("abre en el último día con actas, con el botón de imprimir a la vista", async () => {
    // Fuera de los días del torneo: si «hoy» tiene actas, abre en hoy y la
    // prueba dependía de la fecha en que se corría.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-10T12:00:00"));
    app();
    // El 17 es el último día con partidos terminados: arranca ahí.
    expect(await screen.findByLabelText("Día")).toHaveValue("2026-12-17");
    expect(screen.getAllByRole("link", { name: "Ver acta" })).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Imprimir el acta de este día" })).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("muestra cómo va el torneo: terminados, en juego y goles", async () => {
    api.partidos = [...api.partidos, partido({ id: 4, estado: "EN_CURSO", goles_local: null, goles_visitante: null })];
    app();
    const terminados = await screen.findByText("Terminados");
    expect(terminados.parentElement).toHaveTextContent("3de 4 partidos");
    expect(screen.getByText("En juego").parentElement).toHaveTextContent("1Su acta sale al terminar");
    expect(screen.getByText("Goles").parentElement).toHaveTextContent("117");
  });

  it("lista las actas, filtra por día y ofrece imprimir todas las de ese día", async () => {
    const user = userEvent.setup();
    app();
    await user.selectOptions(await screen.findByLabelText("Día"), "");
    expect(screen.getAllByRole("link", { name: "Ver acta" })).toHaveLength(3);
    expect(screen.getByText(/N\.º 1$/)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Día"), "2026-12-16");
    expect(screen.getAllByRole("link", { name: "Ver acta" })).toHaveLength(2);
    await user.click(screen.getByRole("link", { name: /Imprimir las 2 actas de este día/ }));
    expect(await screen.findByText("EN /reportes/actas?fecha=2026-12-16")).toBeInTheDocument();
  });

  it("cada acta abre en su ruta", async () => {
    const user = userEvent.setup();
    app();
    const enlaces = await screen.findAllByRole("link", { name: "Ver acta" });
    await user.click(enlaces[enlaces.length - 1]);
    expect(await screen.findByText(/EN \/reportes\/partidos\/\d\/acta/)).toBeInTheDocument();
  });

  it("sin partidos terminados lo explica", async () => {
    api.partidos = [];
    app();
    expect(await screen.findByText(/Todavía no hay partidos terminados/)).toBeInTheDocument();
  });
});

describe("ActasDelDiaPage", () => {
  it("arma todas las actas del día, una por hoja y en orden de hora", async () => {
    render(
      <MemoryRouter initialEntries={["/reportes/actas?fecha=2026-12-16"]}>
        <Routes>
          <Route path="/reportes/actas" element={<ActasDelDiaPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByRole("button", { name: "Imprimir / Guardar PDF (2)" })).toBeInTheDocument();
    const titulos = screen.getAllByRole("heading", { name: "Acta de partido" });
    expect(titulos).toHaveLength(2);
    expect(screen.getByText("Medellín Handball Cup · N.º 1")).toBeInTheDocument();
    expect(screen.getByText("Medellín Handball Cup · N.º 2")).toBeInTheDocument();
    expect(api.acta).toHaveBeenCalledTimes(2);
    // La segunda empieza en hoja nueva al imprimir.
    expect(document.querySelectorAll(".acta-siguiente")).toHaveLength(1);
  });

  it("un día sin partidos terminados lo dice", async () => {
    render(
      <MemoryRouter initialEntries={["/reportes/actas?fecha=2026-01-01"]}>
        <Routes>
          <Route path="/reportes/actas" element={<ActasDelDiaPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText("Ese día no hay partidos terminados.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Imprimir/ })).not.toBeInTheDocument();
  });
});

describe("diaInicial", () => {
  const p = (fecha: string) => ({ fecha }) as Partido;
  it("hoy si hay actas de hoy; si no, el último día pasado con actas", () => {
    expect(diaInicial([p("2026-12-16"), p("2026-12-17")], "2026-12-17")).toBe("2026-12-17");
    expect(diaInicial([p("2026-12-16"), p("2026-12-18")], "2026-12-17")).toBe("2026-12-16");
    expect(diaInicial([], "2026-12-17")).toBe("");
  });
});

