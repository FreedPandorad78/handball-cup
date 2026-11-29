import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { hoyLocal } from "../../lib/format";

const api = vi.hoisted(() => ({
  inscripciones: [] as unknown[],
  partidos: [] as unknown[],
  falla: false,
}));
vi.mock("../../api/inscripcionesApi", () => ({
  inscripcionesApi: {
    config: vi.fn(async () => ({ abiertas: true, codigo: "X", anio_edicion: 2026 })),
    list: vi.fn(async () => {
      if (api.falla) throw new Error("caído");
      return api.inscripciones;
    }),
  },
}));
vi.mock("../../api/partidosApi", () => ({ partidosApi: { list: vi.fn(async () => api.partidos) } }));

import { DashboardPage } from "./DashboardPage";

const insc = (id: number, estado: string, categoria = "CADETE_MASCULINO", alertas = 0) => ({ id, estado, categoria, alertas });
const partido = (id: number, fecha: string, hora: string, estado = "PROGRAMADO", planilleros: unknown[] = []) => ({
  id, fecha, hora, estado, planilleros, categoria: "CADETE_MASCULINO",
  equipo_local: { nombre: `Local ${id}` }, equipo_visitante: { nombre: `Visita ${id}` },
});

const app = () => render(<MemoryRouter><DashboardPage /></MemoryRouter>);

beforeEach(() => {
  api.inscripciones = [];
  api.partidos = [];
  api.falla = false;
});

describe("DashboardPage (inicio del organizador)", () => {
  it("muestra primero lo pendiente, con enlace a cada cosa", async () => {
    const hoy = hoyLocal();
    api.inscripciones = [insc(1, "ENVIADA"), insc(2, "ENVIADA", "CADETE_FEMENINO", 1), insc(3, "APROBADA"), insc(4, "OBSERVADA")];
    api.partidos = [partido(1, hoy, "08:00", "EN_CURSO", [{}]), partido(2, hoy, "09:20")];
    app();
    expect(await screen.findByRole("link", { name: /2 inscripciones por revisar/ })).toHaveAttribute(
      "href",
      "/admin/inscripciones?estado=ENVIADA",
    );
    expect(screen.getByText("inscripción con documento repetido")).toBeInTheDocument();
    expect(screen.getByText("partido de hoy sin planillero")).toBeInTheDocument();
    expect(screen.getByText("corrección esperando al entrenador")).toBeInTheDocument();
    expect(screen.getByText("Hay partidos en juego")).toBeInTheDocument();
    expect(screen.getByText("En vivo")).toBeInTheDocument();
    expect(screen.getByText("Sin planillero")).toBeInTheDocument();
    const cadete = screen.getByRole("row", { name: /Cadete Masculino/ });
    expect(cadete).toHaveTextContent("Cadete Masculino111");
  });

  it("sin pendientes lo dice, y cuenta los días al próximo partido", async () => {
    api.partidos = [partido(1, "2999-01-01", "08:00")];
    app();
    expect(await screen.findByText("Todo al día: no hay nada pendiente.")).toBeInTheDocument();
    expect(screen.getByText(/Faltan \d+ días para el próximo partido/)).toBeInTheDocument();
    expect(screen.getByText("Próximos partidos")).toBeInTheDocument();
  });

  it("si una parte no carga, el resto del panel se ve igual", async () => {
    api.falla = true;
    api.partidos = [partido(1, "2999-01-01", "08:00")];
    app();
    expect(await screen.findByText("Próximos partidos")).toBeInTheDocument();
    expect(screen.queryByText("Inscripciones")).not.toBeInTheDocument();
  });
});
