import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { InscripcionResumen } from "../../api/inscripcionesApi";

const api = vi.hoisted(() => ({
  lista: [] as InscripcionResumen[],
  abiertas: true,
  create: vi.fn(),
  camisetas: vi.fn(),
  partidos: [] as unknown[],
  posiciones: [] as unknown[],
}));

vi.mock("../../api/partidosApi", () => ({ partidosApi: { list: vi.fn(async () => api.partidos) } }));
vi.mock("../../api/estadisticasApi", () => ({ estadisticasApi: { posiciones: vi.fn(async () => api.posiciones) } }));

vi.mock("../../api/inscripcionesApi", () => ({
  inscripcionesApi: {
    list: vi.fn(async () => api.lista),
    estado: vi.fn(async () => ({ abiertas: api.abiertas, anio_edicion: 2026 })),
    create: api.create,
    camisetas: api.camisetas,
  },
}));

import { MisEquiposPage } from "./MisEquiposPage";

const fila = (over: Partial<InscripcionResumen>): InscripcionResumen => ({
  id: 1,
  delegado_id: 1,
  delegado_nombre: "Luis",
  delegado_correo: "luis@gmail.com",
  delegado_telefono: "3001234567",
  nombre_equipo: "Halcones",
  categoria: "CADETE_MASCULINO",
  estado: "BORRADOR",
  editable: true,
  observacion: null,
  equipo_id: null,
  total_jugadores: 3,
  total_asistentes: 0,
  fotos_pendientes: 2,
  faltantes: ["Inscribe al menos 7 jugadores (llevas 3)."],
  politica_version: null,
  politica_aceptada_at: null,
  enviada_at: null,
  revisada_at: null,
  created_at: null,
  updated_at: null,
  ...over,
});

function Donde() {
  const l = useLocation();
  return <p>EN {l.pathname + l.search}</p>;
}

function app() {
  return render(
    <MemoryRouter initialEntries={["/entrenador"]}>
      <Routes>
        <Route path="/entrenador" element={<MisEquiposPage />} />
        <Route path="/entrenador/equipos/:id" element={<Donde />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  api.lista = [];
  api.abiertas = true;
  api.create.mockReset();
});

describe("MisEquiposPage", () => {
  it("muestra cada estado en lenguaje simple", async () => {
    api.lista = [
      fila({ id: 1, nombre_equipo: "Halcones" }),
      fila({ id: 2, nombre_equipo: "Águilas", estado: "OBSERVADA", observacion: "Falta la foto de Ana.", total_jugadores: 9 }),
      fila({ id: 3, nombre_equipo: "Leones", estado: "ENVIADA", editable: false }),
    ];
    app();
    expect(await screen.findByText("Sin enviar")).toBeInTheDocument();
    expect(screen.getByText("Hay que corregir algo")).toBeInTheDocument();
    expect(screen.getByText("Falta la foto de Ana.")).toBeInTheDocument();
    expect(screen.getByText("En revisión")).toBeInTheDocument();
    expect(screen.getByText("3 de 16 jugadores · 2 fotos pendientes")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continuar" })).toHaveAttribute("href", "/entrenador/equipos/1");
    expect(screen.getByRole("link", { name: "Corregir" })).toHaveAttribute("href", "/entrenador/equipos/2");
    expect(screen.getByRole("link", { name: "Ver inscripción" })).toHaveAttribute("href", "/entrenador/equipos/3");
  });

  it("crea el primer equipo y pasa directo a los jugadores", async () => {
    api.create.mockResolvedValue({ id: 7 });
    const user = userEvent.setup();
    app();
    await user.click(await screen.findByRole("button", { name: "Inscribir mi primer equipo" }));
    const dialogo = screen.getByRole("dialog", { name: "Inscribir un equipo" });
    await user.type(within(dialogo).getByLabelText("Nombre del equipo"), " Halcones ");
    await user.selectOptions(within(dialogo).getByLabelText("Categoría"), "INFANTIL_FEMENINO");
    await user.click(within(dialogo).getByRole("button", { name: "Crear y seguir" }));

    await waitFor(() =>
      expect(api.create).toHaveBeenCalledWith({ nombre_equipo: "Halcones", categoria: "INFANTIL_FEMENINO" }),
    );
    expect(await screen.findByText("EN /entrenador/equipos/7?paso=jugadores")).toBeInTheDocument();
  });

  it("con las inscripciones cerradas no ofrece crear equipos", async () => {
    api.abiertas = false;
    api.lista = [fila({})];
    app();
    expect(await screen.findByText(/inscripciones de equipos nuevos están cerradas/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Inscribir otro equipo/ })).not.toBeInTheDocument();
  });

  it("con el equipo aprobado muestra el próximo partido, el grupo y los números pendientes", async () => {
    api.lista = [fila({ id: 4, nombre_equipo: "Halcones", estado: "APROBADA", editable: false, equipo_id: 50, delegado_nombre: "Laura Méndez" })];
    const equipo = (id: number, nombre: string) => ({ id, nombre });
    api.partidos = [
      { id: 1, equipo_local_id: 50, equipo_visitante_id: 60, equipo_local: equipo(50, "Halcones"), equipo_visitante: equipo(60, "Pumas"), fecha: "2026-12-16", hora: "08:00", cancha: "Coliseo", estado: "PROGRAMADO" },
      { id: 2, equipo_local_id: 70, equipo_visitante_id: 50, equipo_local: equipo(70, "Leones"), equipo_visitante: equipo(50, "Halcones"), fecha: "2026-12-17", hora: "10:20", cancha: "Coliseo", estado: "PROGRAMADO" },
      { id: 3, equipo_local_id: 60, equipo_visitante_id: 70, equipo_local: equipo(60, "Pumas"), equipo_visitante: equipo(70, "Leones"), fecha: "2026-12-16", hora: "09:00", cancha: "Coliseo", estado: "PROGRAMADO" },
    ];
    api.posiciones = [
      { equipo_id: 60, grupo: "A", categoria: "CADETE_MASCULINO", pj: 1, pts: 2 },
      { equipo_id: 50, grupo: "A", categoria: "CADETE_MASCULINO", pj: 1, pts: 0 },
    ];
    api.camisetas.mockResolvedValue({ equipo_id: 50, jugando_ahora: false, jugadores: [
      { id: 1, nombre: "Ana", numero_camiseta: 7 }, { id: 2, nombre: "Eva", numero_camiseta: null },
    ] });
    app();
    expect(await screen.findByRole("heading", { name: "Hola, Laura" })).toBeInTheDocument();
    expect(screen.getByText("Próximo partido")).toBeInTheDocument();
    expect(screen.getByText("Pumas")).toBeInTheDocument();
    expect(screen.getByText(/Coliseo/)).toBeInTheDocument();
    expect(screen.getByText("2.º")).toBeInTheDocument();
    expect(screen.getByText("0 pts · 1 jugados")).toBeInTheDocument();
    expect(await screen.findByText("1 jugador todavía no tiene número de camiseta.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Poner números de camiseta" })).toHaveAttribute("href", "/entrenador/equipos/4");
  });

  it("en una inscripción a medias dice cuál es el próximo paso", async () => {
    api.lista = [fila({ id: 1 })];
    app();
    expect(await screen.findByText(/Inscribe al menos 7 jugadores/)).toBeInTheDocument();
    expect(screen.getByText("Próximo paso:")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continuar" })).toBeInTheDocument();
  });
});
