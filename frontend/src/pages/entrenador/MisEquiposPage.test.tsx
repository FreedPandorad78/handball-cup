import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { InscripcionResumen } from "../../api/inscripcionesApi";

const api = vi.hoisted(() => ({
  lista: [] as InscripcionResumen[],
  abiertas: true,
  create: vi.fn(),
}));

vi.mock("../../api/inscripcionesApi", () => ({
  inscripcionesApi: {
    list: vi.fn(async () => api.lista),
    estado: vi.fn(async () => ({ abiertas: api.abiertas, anio_edicion: 2026 })),
    create: api.create,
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
});
