import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Equipo } from "../../api/types";

const equipo = (id: number, nombre: string, categoria: Equipo["categoria"], grupo = "A"): Equipo => ({
  id,
  nombre,
  logo_url: null,
  categoria,
  grupo,
  anio_edicion: null,
  color: "#000",
  created_at: null,
  updated_at: null,
});

const EQUIPOS = [
  equipo(1, "Club Itagüí", "CADETE_MASCULINO"),
  equipo(2, "Colegio San Ignacio", "INFANTIL_FEMENINO", "B"),
  equipo(3, "Club Itagüí", "INFANTIL_FEMENINO"),
  equipo(4, "Halcones de Envigado", "CADETE_FEMENINO"),
];

vi.mock("../../api/equiposApi", () => ({
  equiposApi: { list: vi.fn(async () => EQUIPOS), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
}));

import { EquiposAdminPage } from "./EquiposAdminPage";

describe("EquiposAdminPage · buscador", () => {
  it("busca sin importar tildes ni mayúsculas", async () => {
    const user = userEvent.setup();
    render(<EquiposAdminPage />);
    expect(await screen.findByText("4 equipos")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Buscar equipo"), "ITAGUI");
    expect(screen.getByText("Mostrando 2 de 4 equipos")).toBeInTheDocument();
    expect(screen.getAllByText("Club Itagüí")).toHaveLength(2);
    expect(screen.queryByText("Halcones de Envigado")).not.toBeInTheDocument();
  });

  it("filtra por categoría y se combina con la búsqueda", async () => {
    const user = userEvent.setup();
    render(<EquiposAdminPage />);
    await screen.findByText("4 equipos");
    await user.selectOptions(screen.getByLabelText("Categoría"), "INFANTIL_FEMENINO");
    expect(screen.getByText("Mostrando 2 de 4 equipos")).toBeInTheDocument();
    expect(screen.getByText("Infantil Femenino · Grupo B")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Buscar equipo"), "itag");
    expect(screen.getByText("Mostrando 1 de 4 equipos")).toBeInTheDocument();
  });

  it("si nada coincide lo dice y deja limpiar", async () => {
    const user = userEvent.setup();
    render(<EquiposAdminPage />);
    await screen.findByText("4 equipos");
    await user.type(screen.getByLabelText("Buscar equipo"), "zzz");
    expect(screen.getByText("Ningún equipo coincide")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Limpiar filtros" })[0]);
    expect(screen.getByText("4 equipos")).toBeInTheDocument();
    expect(screen.getByText("Halcones de Envigado")).toBeInTheDocument();
  });
});

