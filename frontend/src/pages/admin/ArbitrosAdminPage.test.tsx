import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const m = vi.hoisted(() => ({ lista: [] as unknown[], crear: vi.fn(), actualizar: vi.fn(), borrar: vi.fn() }));
vi.mock("../../api/arbitrosApi", () => ({
  arbitrosApi: { list: vi.fn(async () => m.lista), crear: m.crear, actualizar: m.actualizar, borrar: m.borrar },
}));

import { ArbitrosAdminPage } from "./ArbitrosAdminPage";

beforeEach(() => {
  m.lista = [
    { id: 1, nombre: "Ana Ruiz", activo: true, partidos: 3 },
    { id: 2, nombre: "Luis Mora", activo: true, partidos: 0 },
    { id: 3, nombre: "Paula Henao", activo: false, partidos: 1 },
  ];
  for (const f of [m.crear, m.actualizar, m.borrar]) f.mockReset().mockResolvedValue({});
});

const fila = (nombre: string) => screen.getByText(nombre).closest("li") as HTMLElement;

describe("ArbitrosAdminPage", () => {
  it("agrega un árbitro", async () => {
    const user = userEvent.setup();
    render(<ArbitrosAdminPage />);
    await user.type(await screen.findByLabelText("Agregar árbitro"), "Juan Pérez");
    await user.click(screen.getByRole("button", { name: "Agregar" }));
    await waitFor(() => expect(m.crear).toHaveBeenCalledWith("Juan Pérez"));
    expect(await screen.findByText("Juan Pérez agregado.")).toBeInTheDocument();
  });

  it("solo se puede borrar al que no ha pitado; al resto se le desactiva", async () => {
    const user = userEvent.setup();
    render(<ArbitrosAdminPage />);
    await screen.findByText("Ana Ruiz");
    expect(within(fila("Ana Ruiz")).queryByRole("button", { name: "Borrar" })).not.toBeInTheDocument();
    expect(within(fila("Ana Ruiz")).getByText("3 partidos")).toBeInTheDocument();
    await user.click(within(fila("Ana Ruiz")).getByRole("button", { name: "Desactivar" }));
    await waitFor(() => expect(m.actualizar).toHaveBeenCalledWith(1, { activo: false }));
    await user.click(within(fila("Luis Mora")).getByRole("button", { name: "Borrar" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Borrar" }));
    await waitFor(() => expect(m.borrar).toHaveBeenCalledWith(2));
  });

  it("muestra los desactivados y deja activarlos", async () => {
    const user = userEvent.setup();
    render(<ArbitrosAdminPage />);
    await screen.findByText("Paula Henao");
    expect(within(fila("Paula Henao")).getByText("Desactivado")).toBeInTheDocument();
    await user.click(within(fila("Paula Henao")).getByRole("button", { name: "Activar" }));
    await waitFor(() => expect(m.actualizar).toHaveBeenCalledWith(3, { activo: true }));
  });

  it("avisa si quedan menos de 2 activos (no se podrían cerrar actas)", async () => {
    m.lista = [{ id: 1, nombre: "Ana Ruiz", activo: true, partidos: 0 }];
    render(<ArbitrosAdminPage />);
    expect(await screen.findByText("Hacen falta al menos 2 activos.")).toBeInTheDocument();
  });
});
