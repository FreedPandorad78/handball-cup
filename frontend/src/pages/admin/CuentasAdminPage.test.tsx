import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Usuario } from "../../api/usuariosApi";

const api = vi.hoisted(() => ({
  cuentas: [] as Usuario[],
  create: vi.fn(),
  update: vi.fn(),
}));

vi.mock("../../api/usuariosApi", () => ({
  usuariosApi: {
    list: vi.fn(async () => api.cuentas),
    create: api.create,
    update: api.update,
    remove: vi.fn(),
  },
}));

import { CuentasAdminPage } from "./CuentasAdminPage";

const cuenta = (over: Partial<Usuario>): Usuario => ({
  id: 1,
  nombre: "Ana Pérez",
  username: "ana",
  rol: "ORGANIZADOR",
  activo: true,
  created_at: null,
  updated_at: null,
  ...over,
});

beforeEach(() => {
  api.cuentas = [];
  api.create.mockReset();
  api.update.mockReset();
});

describe("CuentasAdminPage", () => {
  it("agrupa las cuentas por rol", async () => {
    api.cuentas = [
      cuenta({ id: 1, nombre: "Ana Pérez", rol: "ORGANIZADOR" }),
      cuenta({ id: 2, nombre: "Profe Luis", username: "luis", rol: "DELEGADO", activo: false }),
    ];
    render(<CuentasAdminPage />);
    const organizadores = await screen.findByRole("region", { name: "Organizador · 1" });
    expect(within(organizadores).getByText("Ana Pérez")).toBeInTheDocument();
    const entrenadores = screen.getByRole("region", { name: "Entrenador · 1" });
    expect(within(entrenadores).getByText("Profe Luis")).toBeInTheDocument();
    expect(within(entrenadores).getByText("Inactiva")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: /Estadísticas/ })).not.toBeInTheDocument();
  });

  it("crea una cuenta de entrenador con los datos del formulario", async () => {
    api.create.mockResolvedValue(cuenta({ rol: "DELEGADO" }));
    const user = userEvent.setup();
    render(<CuentasAdminPage />);
    await user.click(await screen.findByRole("button", { name: "+ Nueva cuenta" }));
    const dialogo = screen.getByRole("dialog", { name: "Nueva cuenta" });

    await user.type(within(dialogo).getByLabelText("Nombre"), "Profe Luis");
    await user.type(within(dialogo).getByLabelText(/Usuario/), "  Luis ");
    await user.selectOptions(within(dialogo).getByLabelText("Rol"), "DELEGADO");
    expect(within(dialogo).getByText(/inscribir a sus jugadores/)).toBeInTheDocument();
    await user.type(within(dialogo).getByLabelText(/Contraseña/), "clave-segura-1");
    await user.click(within(dialogo).getByRole("button", { name: "Crear" }));

    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
    expect(api.create).toHaveBeenCalledWith({
      nombre: "Profe Luis",
      username: "Luis",
      rol: "DELEGADO",
      password: "clave-segura-1",
      activo: true,
    });
    expect(await screen.findByText(/Entrega el usuario «luis»/)).toBeInTheDocument();
  });

  it("al editar sin escribir contraseña no la envía", async () => {
    api.cuentas = [cuenta({})];
    api.update.mockResolvedValue(cuenta({ nombre: "Ana María" }));
    const user = userEvent.setup();
    render(<CuentasAdminPage />);
    await user.click(await screen.findByRole("button", { name: "Editar" }));
    const dialogo = screen.getByRole("dialog", { name: "Editar cuenta" });
    const nombre = within(dialogo).getByLabelText("Nombre");
    await user.clear(nombre);
    await user.type(nombre, "Ana María");
    await user.click(within(dialogo).getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(1));
    expect(api.update.mock.calls[0][1]).not.toHaveProperty("password");
    expect(api.update.mock.calls[0][1]).toMatchObject({ nombre: "Ana María", rol: "ORGANIZADOR" });
  });
});
